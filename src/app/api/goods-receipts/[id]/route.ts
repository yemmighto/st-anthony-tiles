import { NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { getAuthContext, requirePermission } from "@/lib/rbac";
import { ok, fail, handleError } from "@/lib/api";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "purchase.view");
    const { id } = await params;

    const r = await prisma.goodsReceipt.findFirst({
      where: { id, businessId: ctx.session.businessId },
      include: {
        location: true,
        receivedByUser: { select: { name: true } },
        purchaseOrder: {
          include: { supplier: { select: { id: true, name: true } } },
        },
        lines: {
          include: {
            productVariant: {
              select: { sku: true, baseUnit: true, product: { select: { name: true } } },
            },
          },
        },
      },
    });
    if (!r) return fail("Receipt not found", 404);

    return ok({
      id: r.id,
      receiptNumber: r.receiptNumber,
      status: r.status,
      receivedAt: r.receivedAt,
      confirmedAt: r.confirmedAt,
      extraCostAmount: Number(r.extraCostAmount),
      extraCostMethod: r.extraCostMethod,
      extraCostNotes: r.extraCostNotes,
      notes: r.notes,
      totalAmount: Number(r.totalAmount),
      paidTotal: Number(r.paidTotal),
      balanceDue: Number(r.balanceDue),
      location: { id: r.location.id, name: r.location.name, code: r.location.code },
      receivedBy: r.receivedByUser.name,
      purchaseOrder: { id: r.purchaseOrder.id, orderNumber: r.purchaseOrder.orderNumber },
      supplier: r.purchaseOrder.supplier,
      lines: r.lines.map((l) => ({
        id: l.id,
        productName: l.productVariant.product.name,
        sku: l.productVariant.sku,
        baseUnit: l.productVariant.baseUnit,
        acceptedQty: Number(l.acceptedQty),
        damagedQty: Number(l.damagedQty),
        unitCost: Number(l.unitCost),
        allocatedCost: Number(l.allocatedCost),
        piecesPerCartonSnap: l.piecesPerCartonSnap,
      })),
    });
  } catch (e) {
    return handleError(e);
  }
}
