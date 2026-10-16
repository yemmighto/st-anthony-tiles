import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requirePagePermission } from "@/lib/rbac-server";
import OrderDetailClient from "./order-detail-client";

export default async function OrderDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requirePagePermission("orders.view");
  const { id } = await params;

  const order = await prisma.order.findFirst({
    where: { id, businessId: ctx.session.businessId },
    include: {
      customer: { select: { id: true, name: true, phone: true, email: true, address: true } },
      createdByUser: { select: { name: true } },
      lines: {
        include: {
          productVariant: {
            select: {
              sku: true,
              colour: true,
              size: true,
              baseUnit: true,
              product: { select: { name: true } },
            },
          },
          purchaseLinks: {
            include: {
              purchaseOrder: {
                select: { id: true, orderNumber: true, supplier: { select: { name: true } } },
              },
            },
          },
        },
        orderBy: { id: "asc" },
      },
    },
  });
  if (!order) notFound();

  return (
    <OrderDetailClient
      canEdit={ctx.permissions.has("orders.edit") && order.status === "draft"}
      canConfirm={ctx.permissions.has("orders.create") && order.status === "draft"}
      canCancel={
        ctx.permissions.has("orders.close") &&
        order.status !== "cancelled" &&
        order.status !== "closed"
      }
      order={{
        id: order.id,
        orderNumber: order.orderNumber,
        status: order.status,
        customer: order.customer,
        destinationState: order.destinationState,
        destinationAddress: order.destinationAddress,
        expectedDeliveryDate: order.expectedDeliveryDate?.toISOString() ?? null,
        deliveredAt: order.deliveredAt?.toISOString() ?? null,
        deliveryBillingMode: order.deliveryBillingMode as "separate" | "included",
        sellingSubtotal: Number(order.sellingSubtotal),
        deliveryBilledToCustomer: Number(order.deliveryBilledToCustomer),
        invoiceTotal: Number(order.invoiceTotal),
        supplierCostTotal: Number(order.supplierCostTotal),
        deliveryCostPaidByUs: Number(order.deliveryCostPaidByUs),
        otherExpensesTotal: Number(order.otherExpensesTotal),
        grossProfit: Number(order.grossProfit),
        cashIn: Number(order.cashIn),
        cashOut: Number(order.cashOut),
        notes: order.notes,
        createdBy: order.createdByUser.name,
        createdAt: order.createdAt.toISOString(),
        lines: order.lines.map((l) => ({
          id: l.id,
          productVariantId: l.productVariantId,
          sku: l.productVariant.sku,
          colour: l.productVariant.colour,
          size: l.productVariant.size,
          baseUnit: l.productVariant.baseUnit,
          productName: l.productVariant.product.name,
          quantity: Number(l.quantity),
          sellingUnitPrice: Number(l.sellingUnitPrice),
          lineTotal: Number(l.lineTotal),
          costUnitPrice: l.costUnitPrice ? Number(l.costUnitPrice) : null,
          notes: l.notes,
          purchaseLinks: l.purchaseLinks.map((pl) => ({
            id: pl.id,
            quantityLinked: Number(pl.quantityLinked),
            costPerUnit: Number(pl.costPerUnit),
            purchaseOrder: pl.purchaseOrder,
          })),
        })),
      }}
    />
  );
}
