import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requirePagePermission } from "@/lib/rbac-server";
import ReceiptDetailClient from "./receipt-detail-client";

export default async function ReceiptDetailPage({
  params,
}: {
  params: Promise<{ id: string; receiptId: string }>;
}) {
  const ctx = await requirePagePermission("purchase.view");
  const { id: poId, receiptId } = await params;

  const r = await prisma.goodsReceipt.findFirst({
    where: { id: receiptId, businessId: ctx.session.businessId, purchaseOrderId: poId },
    include: {
      location: { select: { name: true, code: true } },
      receivedByUser: { select: { name: true } },
      supplier: { select: { name: true } },
      purchaseOrder: { select: { orderNumber: true } },
      lines: {
        include: {
          productVariant: {
            select: { sku: true, baseUnit: true, product: { select: { name: true } } },
          },
        },
      },
    },
  });
  if (!r) notFound();

  return (
    <ReceiptDetailClient
      poId={poId}
      receipt={{
        id: r.id,
        receiptNumber: r.receiptNumber,
        status: r.status,
        receivedAt: r.receivedAt.toISOString(),
        confirmedAt: r.confirmedAt?.toISOString() ?? null,
        extraCostAmount: Number(r.extraCostAmount),
        extraCostMethod: r.extraCostMethod,
        extraCostNotes: r.extraCostNotes,
        notes: r.notes,
        totalAmount: Number(r.totalAmount),
        paidTotal: Number(r.paidTotal),
        balanceDue: Number(r.balanceDue),
        location: r.location,
        receivedBy: r.receivedByUser.name,
        supplier: r.supplier,
        poNumber: r.purchaseOrder.orderNumber,
      }}
      lines={r.lines.map((l) => ({
        id: l.id,
        productName: l.productVariant.product.name,
        sku: l.productVariant.sku,
        baseUnit: l.productVariant.baseUnit,
        acceptedQty: Number(l.acceptedQty),
        damagedQty: Number(l.damagedQty),
        unitCost: Number(l.unitCost),
        allocatedCost: Number(l.allocatedCost),
        piecesPerCartonSnap: l.piecesPerCartonSnap,
      }))}
      canConfirm={ctx.permissions.has("purchase.create")}
    />
  );
}
