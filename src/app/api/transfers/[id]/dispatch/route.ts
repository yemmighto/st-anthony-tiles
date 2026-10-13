import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getAuthContext, requirePermission } from "@/lib/rbac";
import { dispatchTransfer, TransferError } from "@/lib/transfers";
import { writeAudit } from "@/lib/audit";
import { notifyTransferDispatched } from "@/lib/notification-hooks";
import { ok, fail, handleError } from "@/lib/api";

const schema = z.object({
  idempotencyKey: z.string().uuid(),
  lines: z
    .array(
      z.object({
        lineId: z.string().uuid(),
        dispatchedQty: z.coerce.number().nonnegative(),
      })
    )
    .min(1),
});

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "transfer.dispatch");
    const { id } = await params;
    const input = schema.parse(await req.json());

    // Source-side access check
    const t = await prisma.stockTransfer.findFirst({
      where: { id, businessId: ctx.session.businessId },
      select: { sourceLocationId: true },
    });
    if (!t) return fail("Transfer not found", 404);
    if (!ctx.locationIds.includes(t.sourceLocationId)) {
      return fail("You don't have access to the source branch", 403);
    }

    try {
      const result = await prisma.$transaction(
        async (tx) =>
          dispatchTransfer(tx, {
            businessId: ctx.session.businessId,
            transferId: id,
            userId: ctx.session.userId,
            idempotencyKey: input.idempotencyKey,
            dispatchedQuantities: input.lines,
          }),
        { isolationLevel: "Serializable" }
      );

      // Notification hook — best effort
      if (!result.idempotentReplay) {
        try {
          const tFull = await prisma.stockTransfer.findUnique({
            where: { id },
            select: {
              transferNumber: true,
              destinationLocationId: true,
              sourceLocation: { select: { name: true } },
            },
          });
          if (tFull) {
            await notifyTransferDispatched(prisma, {
              businessId: ctx.session.businessId,
              transferId: id,
              transferNumber: tFull.transferNumber,
              sourceName: tFull.sourceLocation.name,
              destinationLocationId: tFull.destinationLocationId,
            });
          }
        } catch (e) {
          console.error("[notifications] dispatch hook failed:", e);
        }
      }

      await writeAudit({
        businessId: ctx.session.businessId,
        userId: ctx.session.userId,
        action: "transfer.dispatch",
        entityType: "StockTransfer",
        entityId: id,
        afterData: { dispatched: input.lines },
      });

      return ok(result);
    } catch (e) {
      if (e instanceof TransferError) return fail(e.message, e.status);
      throw e;
    }
  } catch (e) {
    return handleError(e);
  }
}
