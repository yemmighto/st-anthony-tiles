import { NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { getAuthContext, requirePermission } from "@/lib/rbac";
import { ok, fail, handleError } from "@/lib/api";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "purchase.view");
    const { id } = await params;

    const po = await prisma.purchaseOrder.findFirst({
      where: { id, businessId: ctx.session.businessId },
      include: {
        supplier: true,
        destinationLocation: true,
        createdByUser: { select: { name: true } },
        approvedByUser: { select: { name: true } },
        lines: {
          include: {
            productVariant: {
              select: {
                sku: true, baseUnit: true,
                product: { select: { name: true } },
              },
            },
            receiptLines: {
              where: { goodsReceipt: { status: "confirmed" } },
              select: { acceptedQty: true, damagedQty: true },
            },
          },
        },
        goodsReceipts: {
          include: { lines: true },
          orderBy: { receivedAt: "asc" },
        },
      },
    });
    if (!po) return fail("Purchase order not found", 404);

    return ok({
      id: po.id,
      orderNumber: po.orderNumber,
      status: po.status,
      notes: po.notes,
      createdAt: po.createdAt,
      approvedAt: po.approvedAt,
      supplier: { id: po.supplier.id, name: po.supplier.name },
      destination: po.destinationLocation
        ? { id: po.destinationLocation.id, name: po.destinationLocation.name, code: po.destinationLocation.code }
        : null,
      shippingAddress: po.shippingAddress,
      shippingState: po.shippingState,
      createdBy: po.createdByUser.name,
      approvedBy: po.approvedByUser?.name ?? null,
      lines: po.lines.map((l) => {
        const receivedQty = l.receiptLines.reduce((s, r) => s + Number(r.acceptedQty), 0);
        const damagedQty = l.receiptLines.reduce((s, r) => s + Number(r.damagedQty), 0);
        return {
          id: l.id,
          variantId: l.productVariantId,
          productName: l.productVariant.product.name,
          sku: l.productVariant.sku,
          baseUnit: l.productVariant.baseUnit,
          orderedQty: Number(l.orderedQty),
          unitCost: Number(l.unitCost),
          receivedQty,
          damagedQty,
          outstandingQty: Math.max(0, Number(l.orderedQty) - receivedQty),
        };
      }),
      receipts: po.goodsReceipts.map((r) => ({
        id: r.id,
        receiptNumber: r.receiptNumber,
        status: r.status,
        receivedAt: r.receivedAt,
        confirmedAt: r.confirmedAt,
        totalAmount: Number(r.totalAmount),
        paidTotal: Number(r.paidTotal),
        balanceDue: Number(r.balanceDue),
        linesCount: r.lines.length,
      })),
    });
  } catch (e) {
    return handleError(e);
  }
}
