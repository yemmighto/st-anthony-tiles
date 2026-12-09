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
        dispatchedQty: z.coerce.number().nonnegative().optional(),
        dispatchedCartons: z.coerce.number().int().nonnegative().optional(),
        dispatchedPieces: z.coerce.number().int().nonnegative().optional(),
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

    // Load line → variant ppc so we can convert cartons+pieces to pieces
    const lineIds = input.lines.map((l) => l.lineId);
    const linePpcs = await prisma.stockTransferLine.findMany({
      where: { id: { in: lineIds }, transferId: id },
      select: {
        id: true,
        productVariant: { select: { piecesPerCarton: true } },
      },
    });
    const ppcByLineId = new Map(
      linePpcs.map((l) => [l.id, l.productVariant.piecesPerCarton])
    );

    const dispatchedQuantities = input.lines.map((l) => {
      const ppc = ppcByLineId.get(l.lineId) ?? null;
      const isPiece = ppc != null && ppc > 0;
      const dispatchedQty = isPiece
        ? (l.dispatchedCartons ?? 0) * (ppc as number) + (l.dispatchedPieces ?? 0)
        : l.dispatchedQty ?? 0;
      return { lineId: l.lineId, dispatchedQty };
    });

    try {
      const result = await prisma.$transaction(
        async (tx) =>
          dispatchTransfer(tx, {
            businessId: ctx.session.businessId,
            transferId: id,
            userId: ctx.session.userId,
            idempotencyKey: input.idempotencyKey,
            dispatchedQuantities,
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
        afterData: { dispatched: dispatchedQuantities },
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
