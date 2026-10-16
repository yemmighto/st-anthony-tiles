import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requirePagePermission } from "@/lib/rbac-server";
import PODetailClient from "./po-detail-client";

export default async function PurchaseDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requirePagePermission("purchase.view");
  const { id } = await params;

  const po = await prisma.purchaseOrder.findFirst({
    where: { id, businessId: ctx.session.businessId },
    include: {
      supplier: { select: { id: true, name: true } },
      destinationLocation: { select: { id: true, name: true, code: true } },
      lines: {
        include: {
          productVariant: {
            select: { sku: true, baseUnit: true, product: { select: { name: true } } },
          },
          receiptLines: {
            where: { goodsReceipt: { status: "confirmed" } },
            select: { acceptedQty: true, damagedQty: true },
          },
        },
      },
      goodsReceipts: {
        orderBy: { receivedAt: "asc" },
      },
    },
  });
  if (!po) notFound();

  return (
    <PODetailClient
      po={{
        id: po.id,
        orderNumber: po.orderNumber,
        status: po.status,
        notes: po.notes,
        destinationId: po.destinationLocation?.id ?? null,
        supplierId: po.supplier.id,
        supplierName: po.supplier.name,
        destinationName: po.destinationLocation?.name ?? po.shippingState ?? null,
        destinationCode: po.destinationLocation?.code ?? null,
      }}
      lines={po.lines.map((l) => {
        const receivedQty = l.receiptLines.reduce((s, r) => s + Number(r.acceptedQty), 0);
        const damagedQty = l.receiptLines.reduce((s, r) => s + Number(r.damagedQty), 0);
        return {
          id: l.id,
          productName: l.productVariant.product.name,
          sku: l.productVariant.sku,
          baseUnit: l.productVariant.baseUnit,
          orderedQty: Number(l.orderedQty),
          unitCost: Number(l.unitCost),
          receivedQty,
          damagedQty,
          outstandingQty: Math.max(0, Number(l.orderedQty) - receivedQty),
        };
      })}
      receipts={po.goodsReceipts.map((r) => ({
        id: r.id,
        receiptNumber: r.receiptNumber,
        status: r.status,
        receivedAt: r.receivedAt.toISOString(),
        confirmedAt: r.confirmedAt?.toISOString() ?? null,
        totalAmount: Number(r.totalAmount),
        balanceDue: Number(r.balanceDue),
      }))}
      canApprove={ctx.permissions.has("purchase.approve")}
      canReceive={ctx.permissions.has("purchase.create")}
    />
  );
}
