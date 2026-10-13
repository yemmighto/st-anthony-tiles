import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getAuthContext, requirePermission } from "@/lib/rbac";
import { receiveTransfer, TransferError } from "@/lib/transfers";
import { writeAudit } from "@/lib/audit";
import { ok, fail, handleError } from "@/lib/api";

const schema = z.object({
  idempotencyKey: z.string().uuid(),
  notes: z.string().optional(),
  lines: z.array(z.object({
    transferLineId: z.string().uuid(),
    acceptedQty: z.coerce.number().nonnegative(),
    damagedQty: z.coerce.number().nonnegative().default(0),
    notes: z.string().optional(),
  })).min(1),
});

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "transfer.receive");
    const { id } = await params;
    const input = schema.parse(await req.json());

    const t = await prisma.stockTransfer.findFirst({
      where: { id, businessId: ctx.session.businessId },
      select: { transferNumber: true, destinationLocationId: true },
    });
    if (!t) return fail("Transfer not found", 404);

    // Destination-side access check
    if (!ctx.locationIds.includes(t.destinationLocationId)) {
      return fail("You don't have access to the destination branch", 403);
    }

    try {
      const result = await prisma.$transaction(
        async (tx) => receiveTransfer(tx, {
          businessId: ctx.session.businessId,
          transferId: id,
          userId: ctx.session.userId,
          idempotencyKey: input.idempotencyKey,
          receiptNumber: `TRN-${t.transferNumber}-R${Date.now().toString().slice(-4)}`,
          notes: input.notes,
          lines: input.lines,
        }),
        { isolationLevel: "Serializable" }
      );

      await writeAudit({
        businessId: ctx.session.businessId,
        userId: ctx.session.userId,
        action: "transfer.receive",
        entityType: "StockTransfer",
        entityId: id,
        afterData: { lines: input.lines },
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
