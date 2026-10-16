import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getAuthContext, requirePermission } from "@/lib/rbac";
import { writeAudit } from "@/lib/audit";
import { ok, created, fail, handleError } from "@/lib/api";
import { dec } from "@/lib/money";

const createSchema = z.object({
  purchaseOrderId: z.string().uuid(),
  notes: z.string().optional(),
  extraCostAmount: z.coerce.number().nonnegative().default(0),
  extraCostMethod: z.enum(["by_value", "by_qty"]).default("by_value"),
  extraCostNotes: z.string().optional(),
  lines: z
    .array(
      z.object({
        purchaseOrderLineId: z.string().uuid(),
        acceptedQty: z.coerce.number().nonnegative(),
        damagedQty: z.coerce.number().nonnegative().default(0),
        notes: z.string().optional(),
      })
    )
    .min(1),
});

export async function POST(req: NextRequest) {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "purchase.create");
    const input = createSchema.parse(await req.json());

    const po = await prisma.purchaseOrder.findFirst({
      where: { id: input.purchaseOrderId, businessId: ctx.session.businessId },
      include: { lines: true },
    });
    if (!po) return fail("Purchase order not found", 404);
    if (po.status === "draft") return fail("Approve the purchase order first", 400);
    if (po.status === "received" || po.status === "cancelled") {
      return fail(`PO is ${po.status}`, 400);
    }

    if (!po.destinationLocationId) {
      return fail("This PO has no destination location. Goods receipts only apply to stock purchases, not distributor orders.", 400);
    }
    if (!ctx.locationIds.includes(po.destinationLocationId)) {
      return fail("No access to destination branch", 403);
    }

    // Validate lines
    const poLineIds = new Set(po.lines.map((l) => l.id));
    const acceptedAny = input.lines.some((l) => l.acceptedQty > 0 || l.damagedQty > 0);
    if (!acceptedAny) return fail("Receipt has no received quantities");

    for (const l of input.lines) {
      if (!poLineIds.has(l.purchaseOrderLineId)) return fail("Invalid PO line id", 400);
    }

    // Increment receipt sequence
    const seqRows = await prisma.$queryRaw<Array<{ receiptSeq: number }>>`
      UPDATE "businesses" SET "receiptSeq" = "receiptSeq" + 1
      WHERE id = ${ctx.session.businessId}
      RETURNING "receiptSeq"
    `;
    if (!seqRows.length) return fail("Business not found", 500);
    const seq = seqRows[0].receiptSeq;
    const receiptNumber = `GRN-${String(seq).padStart(6, "0")}`;

    // ── Create the receipt (all scalar FKs explicit, no nested relations) ──
    const receipt = await prisma.goodsReceipt.create({
      data: {
        businessId: ctx.session.businessId,
        purchaseOrderId: po.id,
        supplierId: po.supplierId,          // ← required by schema
        locationId: po.destinationLocationId,
        receiptNumber,
        status: "pending",
        receivedBy: ctx.session.userId,
        extraCostAmount: dec(input.extraCostAmount || 0),
        extraCostMethod: input.extraCostMethod,
        extraCostNotes: input.extraCostNotes || null,
        notes: input.notes || null,
      },
    });

    // Create lines separately (avoids checked-vs-unchecked ambiguity)
    await prisma.goodsReceiptLine.createMany({
      data: input.lines.map((l) => {
        const poLine = po.lines.find((x) => x.id === l.purchaseOrderLineId)!;
        return {
          goodsReceiptId: receipt.id,
          purchaseOrderLineId: l.purchaseOrderLineId,
          productVariantId: poLine.productVariantId,
          acceptedQty: dec(l.acceptedQty),
          damagedQty: dec(l.damagedQty),
          unitCost: poLine.unitCost,
          notes: l.notes || null,
        };
      }),
    });

    await writeAudit({
      businessId: ctx.session.businessId,
      userId: ctx.session.userId,
      action: "goods_receipt.create",
      entityType: "GoodsReceipt",
      entityId: receipt.id,
      afterData: { receiptNumber, poId: po.id },
    });

    return created({ id: receipt.id, receiptNumber });
  } catch (e) {
    return handleError(e);
  }
}
