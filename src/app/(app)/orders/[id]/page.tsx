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
      purchaseOrders: {
        include: {
          supplier: { select: { id: true, name: true } },
          destinationLocation: { select: { id: true, name: true } },
          lines: { select: { id: true, orderedQty: true, unitCost: true } },
          _count: { select: { goodsReceipts: true } },
        },
        orderBy: { createdAt: "asc" },
      },
      deliveries: {
        include: {
          recordedByUser: { select: { name: true } },
        },
        orderBy: { createdAt: "desc" },
      },
      relatedTrips: {
        include: {
          truck: { select: { id: true, serialCode: true } },
          driver: { select: { id: true, name: true } },
        },
        orderBy: { tripDate: "desc" },
      },
      sales: {
        select: {
          id: true,
          invoiceNumber: true,
          returns: {
            orderBy: { createdAt: "desc" },
            select: {
              id: true,
              returnNumber: true,
              status: true,
              reason: true,
              totalCredit: true,
              appliedToSale: true,
              creditedToCustomer: true,
              createdAt: true,
            },
          },
        },
      },
      customerPayments: {
        include: {
          receivedByUser: { select: { name: true } },
        },
        orderBy: { createdAt: "desc" },
      },
      supplierPayments: {
        include: {
          paidByUser: { select: { name: true } },
          supplier: { select: { id: true, name: true } },
        },
        orderBy: { createdAt: "desc" },
      },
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
        ["draft", "confirmed", "ordered"].includes(order.status)
      }
      canClose={
        ctx.permissions.has("orders.close") &&
        ["delivered", "invoiced"].includes(order.status)
      }
      canLinkPurchase={
        ctx.permissions.has("orders.link_purchase") && order.status !== "cancelled"
      }
      canRecordDelivery={
        ctx.permissions.has("orders.record_delivery") &&
        order.status !== "cancelled" &&
        order.status !== "closed"
      }
      canCreateDeliveryTrip={
        ctx.permissions.has("services.trip.record") &&
        order.status !== "cancelled" &&
        order.status !== "closed"
      }
      relatedTrips={order.relatedTrips.map((t) => ({
        id: t.id,
        tripNumber: t.tripNumber,
        tripDate: t.tripDate.toISOString(),
        status: t.status,
        origin: t.origin,
        destination: t.destination,
        truckSerialCode: t.truck.serialCode,
        driverName: t.driver.name,
        customerCharge: Number(t.customerCharge),
        totalTripCost: Number(t.totalTripCost),
        grossProfit: Number(t.grossProfit),
      }))}
      deliveries={order.deliveries.map((d) => ({
        id: d.id,
        deliveryNumber: d.deliveryNumber,
        status: d.status,
        deliveredAt: d.deliveredAt?.toISOString() ?? null,
        deliveredBy: d.deliveredBy,
        deliveredByPhone: d.deliveredByPhone,
        destinationState: d.destinationState,
        destinationAddress: d.destinationAddress,
        deliveryCostPaidByUs: Number(d.deliveryCostPaidByUs),
        deliveryBilledToCustomer: Number(d.deliveryBilledToCustomer),
        deliveryPaidBy: d.deliveryPaidBy,
        proofNotes: d.proofNotes,
        recordedBy: d.recordedByUser.name,
        createdAt: d.createdAt.toISOString(),
      }))}
      canReceivePayment={
        ctx.permissions.has("payment.receive") &&
        order.status !== "cancelled"
      }
      canPaySupplier={
        ctx.permissions.has("purchase.approve") &&
        order.status !== "cancelled"
      }
      customerPayments={order.customerPayments.map((p) => ({
        id: p.id,
        amount: Number(p.amount),
        method: p.method,
        reference: p.reference,
        notes: p.notes,
        receivedBy: p.receivedByUser.name,
        createdAt: p.createdAt.toISOString(),
      }))}
      supplierPayments={order.supplierPayments.map((p) => ({
        id: p.id,
        amount: Number(p.amount),
        method: p.method,
        reference: p.reference,
        notes: p.notes,
        paidBy: p.paidByUser.name,
        supplierName: p.supplier.name,
        supplierId: p.supplier.id,
        createdAt: p.createdAt.toISOString(),
      }))}
      canIssueInvoice={
        ctx.permissions.has("orders.invoice") &&
        !order.sales[0] &&
        (order.status === "delivered" || order.status === "closed")
      }
      invoiceSaleId={order.sales[0]?.id ?? null}
      invoiceNumber={order.sales[0]?.invoiceNumber ?? null}
      canProcessReturns={
        ctx.permissions.has("returns.process") &&
        !!order.sales[0] &&
        (order.status === "invoiced" || order.status === "closed")
      }
      returns={(order.sales[0]?.returns ?? []).map((r) => ({
        id: r.id,
        returnNumber: r.returnNumber,
        status: r.status,
        reason: r.reason,
        totalCredit: Number(r.totalCredit),
        appliedToSale: Number(r.appliedToSale),
        creditedToCustomer: Number(r.creditedToCustomer),
        createdAt: r.createdAt.toISOString(),
      }))}
      purchaseOrders={order.purchaseOrders.map((po) => ({
        id: po.id,
        orderNumber: po.orderNumber,
        status: po.status,
        supplier: po.supplier,
        destination: po.destinationLocation,
        shippingAddress: po.shippingAddress,
        shippingState: po.shippingState,
        linesCount: po.lines.length,
        totalCost: po.lines.reduce(
          (s, l) => s + Number(l.orderedQty) * Number(l.unitCost),
          0
        ),
        receiptsCount: po._count.goodsReceipts,
        notes: po.notes,
        createdAt: po.createdAt.toISOString(),
      }))}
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
