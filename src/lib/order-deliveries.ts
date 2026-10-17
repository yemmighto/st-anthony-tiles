import { Prisma } from "@prisma/client";
import { round2, dec } from "@/lib/money";

export class DeliveryError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

// ─────────────────────────────────────────────────
// Generate a unique delivery number (DEL-000NN)
// ─────────────────────────────────────────────────
async function nextDeliveryNumber(
  tx: Prisma.TransactionClient
): Promise<string> {
  // Use the business sequence used for orders (WH-...), or reuse a shared one
  // For simplicity, use a dedicated counter via raw SQL on a small table.
  // We'll reuse Businesses with a new column — but to avoid schema changes here,
  // derive from order: WH-00042 → DEL-00042-1 (per-order sequence).
  // Simpler: use a global sequence counter.

  // We'll use the timestamp approach: DEL-<unix-ms>
  // Human-friendly: DEL-YYYYMMDD-XXXX where XXXX is random
  const d = new Date();
  const ymd =
    d.getFullYear().toString() +
    String(d.getMonth() + 1).padStart(2, "0") +
    String(d.getDate()).padStart(2, "0");
  const rand = Math.floor(1000 + Math.random() * 9000);
  const candidate = `DEL-${ymd}-${rand}`;

  // Check collision (extremely unlikely)
  const existing = await tx.orderDelivery.findUnique({
    where: { deliveryNumber: candidate },
    select: { id: true },
  });
  if (existing) {
    // Retry once with a different random
    return `DEL-${ymd}-${Math.floor(1000 + Math.random() * 9000)}`;
  }
  return candidate;
}

// ─────────────────────────────────────────────────
// Refresh order totals (shared logic with order-purchase-links.ts)
// ─────────────────────────────────────────────────
async function refreshOrderTotals(
  tx: Prisma.TransactionClient,
  orderId: string
) {
  const order = await tx.order.findUniqueOrThrow({
    where: { id: orderId },
    include: {
      lines: true,
      purchaseLinks: true,
      deliveries: true,
      customerPayments: true,
      supplierPayments: true,
      expenses: true,
      sales: { select: { id: true } },
    },
  });

  let sellingSubtotal = 0;
  for (const l of order.lines) {
    sellingSubtotal = round2(sellingSubtotal + Number(l.lineTotal));
  }

  const deliveryBilledToCustomer =
    order.deliveryBillingMode === "separate"
      ? order.deliveries.reduce((s, d) => s + Number(d.deliveryBilledToCustomer), 0)
      : 0;

  const invoiceTotal = round2(sellingSubtotal + deliveryBilledToCustomer);

  let supplierCostTotal = 0;
  for (const link of order.purchaseLinks) {
    supplierCostTotal = round2(
      supplierCostTotal + Number(link.costPerUnit) * Number(link.quantityLinked)
    );
  }

  const deliveryCostPaidByUs = order.deliveries.reduce(
    (s, d) => s + Number(d.deliveryCostPaidByUs),
    0
  );

  const otherExpensesTotal = order.expenses
    .filter((e) => e.status === "approved")
    .reduce((s, e) => s + Number(e.amount), 0);

  const grossProfit = round2(
    invoiceTotal - supplierCostTotal - deliveryCostPaidByUs - otherExpensesTotal
  );

  const cashIn = order.customerPayments.reduce((s, p) => s + Number(p.amount), 0);
  const supplierOut = order.supplierPayments.reduce((s, p) => s + Number(p.amount), 0);
  const cashOut = round2(supplierOut + deliveryCostPaidByUs + otherExpensesTotal);

  await tx.order.update({
    where: { id: orderId },
    data: {
      sellingSubtotal: dec(sellingSubtotal),
      deliveryBilledToCustomer: dec(deliveryBilledToCustomer),
      invoiceTotal: dec(invoiceTotal),
      supplierCostTotal: dec(supplierCostTotal),
      deliveryCostPaidByUs: dec(deliveryCostPaidByUs),
      otherExpensesTotal: dec(otherExpensesTotal),
      grossProfit: dec(grossProfit),
      cashIn: dec(cashIn),
      cashOut: dec(cashOut),
    },
  });

  // Sync linked Sale (if any) so paidTotal / balanceDue stay in step
  for (const sale of order.sales) {
    await tx.sale.update({
      where: { id: sale.id },
      data: {
        paidTotal: dec(cashIn),
        balanceDue: dec(Math.max(0, invoiceTotal - cashIn)),
      },
    });
  }
}

// ─────────────────────────────────────────────────
// Record a delivery for an order
// ─────────────────────────────────────────────────
export type RecordDeliveryParams = {
  businessId: string;
  orderId: string;
  userId: string;
  deliveredAt?: Date | null;
  deliveredBy?: string | null;         // driver name
  deliveredByPhone?: string | null;    // driver phone
  deliveryCostPaidByUs: number;
  deliveryBilledToCustomer: number;
  deliveryPaidBy: "us" | "customer";
  proofNotes?: string | null;
};

export async function recordOrderDelivery(
  tx: Prisma.TransactionClient,
  params: RecordDeliveryParams
) {
  const order = await tx.order.findFirst({
    where: { id: params.orderId, businessId: params.businessId },
    include: { deliveries: true, purchaseOrders: true },
  });
  if (!order) throw new DeliveryError("Order not found", 404);

  if (order.status === "cancelled") {
    throw new DeliveryError("Cannot record delivery for a cancelled order", 409);
  }
  if (order.deliveries.length > 0) {
    throw new DeliveryError(
      "This order already has a delivery recorded. Edit the existing one instead.",
      409
    );
  }

  if (!Number.isFinite(params.deliveryCostPaidByUs) || params.deliveryCostPaidByUs < 0) {
    throw new DeliveryError("Delivery cost must be non-negative");
  }
  if (
    !Number.isFinite(params.deliveryBilledToCustomer) ||
    params.deliveryBilledToCustomer < 0
  ) {
    throw new DeliveryError("Billed amount must be non-negative");
  }

  // If billing mode is "included", force billed=0 (baked into prices)
  const billed =
    order.deliveryBillingMode === "included" ? 0 : params.deliveryBilledToCustomer;

  const deliveryNumber = await nextDeliveryNumber(tx);
  const deliveredAt = params.deliveredAt ?? new Date();

  const delivery = await tx.orderDelivery.create({
    data: {
      orderId: params.orderId,
      deliveryNumber,
      status: "delivered",
      deliveredAt,
      deliveredBy: params.deliveredBy ?? null,
      deliveredByPhone: params.deliveredByPhone ?? null,
      destinationState: order.destinationState,
      destinationAddress: order.destinationAddress,
      deliveryCostPaidByUs: dec(params.deliveryCostPaidByUs),
      deliveryBilledToCustomer: dec(billed),
      deliveryPaidBy: params.deliveryPaidBy,
      proofNotes: params.proofNotes ?? null,
      recordedBy: params.userId,
    },
  });

  // Move order to delivered
  await tx.order.update({
    where: { id: params.orderId },
    data: {
      status: "delivered",
      deliveredAt,
    },
  });

  // Auto-mark linked POs as received
  if (order.purchaseOrders.length > 0) {
    await tx.purchaseOrder.updateMany({
      where: {
        id: { in: order.purchaseOrders.map((po) => po.id) },
        status: { in: ["draft", "approved"] },
      },
      data: { status: "received" },
    });
  }

  await refreshOrderTotals(tx, params.orderId);

  return {
    id: delivery.id,
    deliveryNumber: delivery.deliveryNumber,
    deliveredAt: delivery.deliveredAt,
  };
}

// ─────────────────────────────────────────────────
// Update a delivery
// ─────────────────────────────────────────────────
export type UpdateDeliveryParams = {
  businessId: string;
  orderId: string;
  deliveryId: string;
  userId: string;
  deliveredAt?: Date | null;
  deliveredBy?: string | null;
  deliveredByPhone?: string | null;
  deliveryCostPaidByUs?: number;
  deliveryBilledToCustomer?: number;
  deliveryPaidBy?: "us" | "customer";
  proofNotes?: string | null;
};

export async function updateOrderDelivery(
  tx: Prisma.TransactionClient,
  params: UpdateDeliveryParams
) {
  const order = await tx.order.findFirst({
    where: { id: params.orderId, businessId: params.businessId },
    select: { id: true, status: true, deliveryBillingMode: true },
  });
  if (!order) throw new DeliveryError("Order not found", 404);

  if (order.status === "invoiced" || order.status === "closed") {
    throw new DeliveryError(
      `Cannot edit delivery once order is ${order.status}.`,
      409
    );
  }

  const delivery = await tx.orderDelivery.findFirst({
    where: { id: params.deliveryId, orderId: params.orderId },
  });
  if (!delivery) throw new DeliveryError("Delivery not found", 404);

  if (
    params.deliveryCostPaidByUs !== undefined &&
    (!Number.isFinite(params.deliveryCostPaidByUs) || params.deliveryCostPaidByUs < 0)
  ) {
    throw new DeliveryError("Delivery cost must be non-negative");
  }

  const billed =
    order.deliveryBillingMode === "included"
      ? 0
      : params.deliveryBilledToCustomer !== undefined
      ? params.deliveryBilledToCustomer
      : undefined;

  if (billed !== undefined && (!Number.isFinite(billed) || billed < 0)) {
    throw new DeliveryError("Billed amount must be non-negative");
  }

  await tx.orderDelivery.update({
    where: { id: params.deliveryId },
    data: {
      deliveredAt:
        params.deliveredAt === undefined ? undefined : params.deliveredAt,
      deliveredBy:
        params.deliveredBy === undefined ? undefined : params.deliveredBy,
      deliveredByPhone:
        params.deliveredByPhone === undefined ? undefined : params.deliveredByPhone,
      deliveryCostPaidByUs:
        params.deliveryCostPaidByUs === undefined
          ? undefined
          : dec(params.deliveryCostPaidByUs),
      deliveryBilledToCustomer: billed === undefined ? undefined : dec(billed),
      deliveryPaidBy: params.deliveryPaidBy ?? undefined,
      proofNotes: params.proofNotes === undefined ? undefined : params.proofNotes,
    },
  });

  await refreshOrderTotals(tx, params.orderId);
}

// ─────────────────────────────────────────────────
// Delete a delivery
// ─────────────────────────────────────────────────
export async function deleteOrderDelivery(
  tx: Prisma.TransactionClient,
  params: { businessId: string; orderId: string; deliveryId: string }
) {
  const order = await tx.order.findFirst({
    where: { id: params.orderId, businessId: params.businessId },
    include: { deliveries: true },
  });
  if (!order) throw new DeliveryError("Order not found", 404);

  if (order.status === "invoiced" || order.status === "closed") {
    throw new DeliveryError(
      `Cannot delete delivery once order is ${order.status}.`,
      409
    );
  }

  const delivery = order.deliveries.find((d) => d.id === params.deliveryId);
  if (!delivery) throw new DeliveryError("Delivery not found", 404);

  await tx.orderDelivery.delete({ where: { id: params.deliveryId } });

  // Revert order status to "confirmed" if no more deliveries exist
  const remaining = await tx.orderDelivery.count({
    where: { orderId: params.orderId },
  });

  if (remaining === 0 && order.status === "delivered") {
    await tx.order.update({
      where: { id: params.orderId },
      data: {
        status: "confirmed",
        deliveredAt: null,
      },
    });
  }

  await refreshOrderTotals(tx, params.orderId);
}
