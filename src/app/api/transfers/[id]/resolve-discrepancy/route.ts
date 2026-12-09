import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getAuthContext, requirePermission } from "@/lib/rbac";
import { resolveDiscrepancy, TransferError } from "@/lib/transfers";
import { writeAudit } from "@/lib/audit";
import { ok, fail, handleError } from "@/lib/api";

const schema = z.object({
  outcome: z.enum(["subsequent_receipt", "damage", "loss_adjustment"]),
  reason: z.string().min(3),
  lines: z.array(z.object({
    transferLineId: z.string().uuid(),
    qty: z.coerce.number().positive().optional(),
    qtyCartons: z.coerce.number().int().nonnegative().optional(),
    qtyPieces: z.coerce.number().int().nonnegative().optional(),
  })).optional(),
});

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "inventory.adjust");
    const { id } = await params;
    const input = schema.parse(await req.json());

    // Resolver must have access to either side
    const t = await prisma.stockTransfer.findFirst({
      where: { id, businessId: ctx.session.businessId },
      select: { sourceLocationId: true, destinationLocationId: true },
    });
    if (!t) return fail("Transfer not found", 404);
    const hasAccess =
      ctx.locationIds.includes(t.sourceLocationId) ||
      ctx.locationIds.includes(t.destinationLocationId);
    if (!hasAccess) {
      return fail("You don't have access to either branch on this transfer", 403);
    }

    let convertedLines: { transferLineId: string; qty: number }[] | undefined =
      input.lines?.map((l) => ({ transferLineId: l.transferLineId, qty: l.qty ?? 0 }));
    if (input.outcome === "subsequent_receipt" && input.lines && input.lines.length > 0) {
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
      convertedLines = input.lines.map((l) => {
        const ppc = ppcByLineId.get(l.transferLineId) ?? null;
        const isPiece = ppc != null && ppc > 0;
        const qty = isPiece
          ? (l.qtyCartons ?? 0) * (ppc as number) + (l.qtyPieces ?? 0)
          : l.qty ?? 0;
        return { transferLineId: l.transferLineId, qty };
      });
    }

    try {
      const result = await prisma.$transaction(
        async (tx) => resolveDiscrepancy(tx, {
          businessId: ctx.session.businessId,
          transferId: id,
          userId: ctx.session.userId,
          outcome: input.outcome,
          reason: input.reason,
          lines: convertedLines,
        }),
        { isolationLevel: "Serializable" }
      );

      await writeAudit({
        businessId: ctx.session.businessId,
        userId: ctx.session.userId,
        action: "transfer.resolve_discrepancy",
        entityType: "StockTransfer",
        entityId: id,
        afterData: { ...input, lines: convertedLines },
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
