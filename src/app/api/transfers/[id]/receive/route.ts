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
    acceptedQty: z.coerce.number().nonnegative().optional(),
    damagedQty: z.coerce.number().nonnegative().optional(),
    acceptedCartons: z.coerce.number().int().nonnegative().optional(),
    acceptedPieces: z.coerce.number().int().nonnegative().optional(),
    damagedCartons: z.coerce.number().int().nonnegative().optional(),
    damagedPieces: z.coerce.number().int().nonnegative().optional(),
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

    // Load line → variant ppc so we can convert cartons+pieces to pieces
    const lineIds = input.lines.map((l) => l.transferLineId);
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

    const convertedLines = input.lines.map((l) => {
      const ppc = ppcByLineId.get(l.transferLineId) ?? null;
      const isPiece = ppc != null && ppc > 0;
      const acceptedQty = isPiece
        ? (l.acceptedCartons ?? 0) * (ppc as number) + (l.acceptedPieces ?? 0)
        : l.acceptedQty ?? 0;
      const damagedQty = isPiece
        ? (l.damagedCartons ?? 0) * (ppc as number) + (l.damagedPieces ?? 0)
        : l.damagedQty ?? 0;
      return { transferLineId: l.transferLineId, acceptedQty, damagedQty, notes: l.notes };
    });

    try {
      const result = await prisma.$transaction(
        async (tx) => receiveTransfer(tx, {
          businessId: ctx.session.businessId,
          transferId: id,
          userId: ctx.session.userId,
          idempotencyKey: input.idempotencyKey,
          receiptNumber: `TRN-${t.transferNumber}-R${Date.now().toString().slice(-4)}`,
          notes: input.notes,
          lines: convertedLines,
        }),
        { isolationLevel: "Serializable" }
      );

      await writeAudit({
        businessId: ctx.session.businessId,
        userId: ctx.session.userId,
        action: "transfer.receive",
        entityType: "StockTransfer",
        entityId: id,
        afterData: { lines: convertedLines },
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
