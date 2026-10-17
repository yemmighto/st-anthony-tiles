import { Prisma } from "@prisma/client";
import { round2, dec } from "@/lib/money";

export class OrderError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

// ─────────────────────────────────────────────────
// Order number generation (atomic, uses Business.orderSeq)
// ─────────────────────────────────────────────────
async function nextOrderNumber(
  tx: Prisma.TransactionClient,
  businessId: string
): Promise<string> {
  const rows = await tx.$queryRaw<Array<{ orderSeq: number }>>`
    UPDATE "businesses"
    SET "orderSeq" = "orderSeq" + 1
    WHERE id = ${businessId}
    RETURNING "orderSeq"
  `;
  if (!rows.length) throw new OrderError("Business not found", 500);
  return `WH-${String(rows[0].orderSeq).padStart(5, "0")}`;
}

// ─────────────────────────────────────────────────
// Recompute order totals from lines + linked data
// ─────────────────────────────────────────────────
async function recomputeOrderTotals(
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
    },
  });

  // Selling side
  let sellingSubtotal = 0;
  for (const l of order.lines) {
    sellingSubtotal = round2(sellingSubtotal + Number(l.lineTotal));
  }

  // Delivery billed to customer (only when mode is "separate")
  const deliveryBilledToCustomer =
    order.deliveryBillingMode === "separate"
      ? order.deliveries.reduce((s, d) => s + Number(d.deliveryBilledToCustomer), 0)
      : 0;

  const invoiceTotal = round2(sellingSubtotal + deliveryBilledToCustomer);

  // Supplier cost from links
  let supplierCostTotal = 0;
  for (const link of order.purchaseLinks) {
    supplierCostTotal = round2(
      supplierCostTotal + Number(link.costPerUnit) * Number(link.quantityLinked)
    );
  }

  // Delivery cost paid by us (from delivery records)
  const deliveryCostPaidByUs = order.deliveries.reduce(
    (s, d) => s + Number(d.deliveryCostPaidByUs),
    0
  );

  // Other expenses tagged to this order
  const otherExpensesTotal = order.expenses
    .filter((e) => e.status === "approved")
    .reduce((s, e) => s + Number(e.amount), 0);

  const grossProfit = round2(
    invoiceTotal - supplierCostTotal - deliveryCostPaidByUs - otherExpensesTotal
  );

  // Cash position
  const cashIn = order.customerPayments.reduce((s, p) => s + Number(p.amount), 0);
  const supplierOut = order.supplierPayments.reduce((s, p) => s + Number(p.amount), 0);
  const deliveryOut = deliveryCostPaidByUs;
  const expenseOut = otherExpensesTotal;
  const cashOut = round2(supplierOut + deliveryOut + expenseOut);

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
}

// ─────────────────────────────────────────────────
// Create order (draft)
// ─────────────────────────────────────────────────
export type CreateOrderParams = {
  businessId: string;
  customerId: string;
  userId: string;
  expectedDeliveryDate?: Date | null;
  destinationState?: string | null;
  destinationAddress?: string | null;
  deliveryBillingMode?: "separate" | "included";
  notes?: string | null;
};

export async function createOrder(
  tx: Prisma.TransactionClient,
  params: CreateOrderParams
) {
  const {
    businessId,
    customerId,
    userId,
    expectedDeliveryDate,
    destinationState,
    destinationAddress,
    deliveryBillingMode = "separate",
    notes,
  } = params;

  const customer = await tx.customer.findFirst({
    where: { id: customerId, businessId, status: "active" },
    select: { id: true },
  });
  if (!customer) throw new OrderError("Customer not found or inactive", 404);

  const orderNumber = await nextOrderNumber(tx, businessId);

  const order = await tx.order.create({
    data: {
      businessId,
      customerId,
      orderNumber,
      status: "draft",
      expectedDeliveryDate: expectedDeliveryDate ?? null,
      destinationState: destinationState ?? null,
      destinationAddress: destinationAddress ?? null,
      deliveryBillingMode,
      notes: notes ?? null,
      createdBy: userId,
    },
  });

  return {
    id: order.id,
    orderNumber: order.orderNumber,
    status: order.status,
  };
}

// ─────────────────────────────────────────────────
// Update order (only while draft)
// ─────────────────────────────────────────────────
export type UpdateOrderParams = {
  businessId: string;
  orderId: string;
  expectedDeliveryDate?: Date | null;
  destinationState?: string | null;
  destinationAddress?: string | null;
  deliveryBillingMode?: "separate" | "included";
  notes?: string | null;
};

export async function updateOrder(
  tx: Prisma.TransactionClient,
  params: UpdateOrderParams
) {
  const existing = await tx.order.findFirst({
    where: { id: params.orderId, businessId: params.businessId },
    select: { id: true, status: true },
  });
  if (!existing) throw new OrderError("Order not found", 404);
  if (existing.status !== "draft") {
    throw new OrderError("Only draft orders can be edited", 409);
  }

  await tx.order.update({
    where: { id: params.orderId },
    data: {
      expectedDeliveryDate:
        params.expectedDeliveryDate === undefined ? undefined : params.expectedDeliveryDate,
      destinationState:
        params.destinationState === undefined ? undefined : params.destinationState,
      destinationAddress:
        params.destinationAddress === undefined ? undefined : params.destinationAddress,
      deliveryBillingMode: params.deliveryBillingMode ?? undefined,
      notes: params.notes === undefined ? undefined : params.notes,
    },
  });

  await recomputeOrderTotals(tx, params.orderId);
}

// ─────────────────────────────────────────────────
// Add / update / remove lines (only while draft)
// ─────────────────────────────────────────────────
export type AddOrderLineParams = {
  businessId: string;
  orderId: string;
  productVariantId: string;
  quantity: number;
  sellingUnitPrice: number;
  notes?: string | null;
};

export async function addOrderLine(
  tx: Prisma.TransactionClient,
  params: AddOrderLineParams
) {
  const order = await tx.order.findFirst({
    where: { id: params.orderId, businessId: params.businessId },
    select: { id: true, status: true },
  });
  if (!order) throw new OrderError("Order not found", 404);
  if (order.status !== "draft") {
    throw new OrderError("Only draft orders can be edited", 409);
  }

  if (!Number.isFinite(params.quantity) || params.quantity <= 0) {
    throw new OrderError("Quantity must be greater than zero");
  }
  if (!Number.isFinite(params.sellingUnitPrice) || params.sellingUnitPrice < 0) {
    throw new OrderError("Selling price must be non-negative");
  }

  const variant = await tx.productVariant.findFirst({
    where: {
      id: params.productVariantId,
      product: { businessId: params.businessId },
    },
    select: { id: true },
  });
  if (!variant) throw new OrderError("Product variant not found", 404);

  const lineTotal = round2(params.quantity * params.sellingUnitPrice);

  const line = await tx.orderLine.create({
    data: {
      orderId: params.orderId,
      productVariantId: params.productVariantId,
      quantity: new Prisma.Decimal(params.quantity),
      sellingUnitPrice: dec(params.sellingUnitPrice),
      lineTotal: dec(lineTotal),
      notes: params.notes ?? null,
    },
  });

  await recomputeOrderTotals(tx, params.orderId);

  return { id: line.id };
}

export async function updateOrderLine(
  tx: Prisma.TransactionClient,
  params: {
    businessId: string;
    orderId: string;
    lineId: string;
    quantity?: number;
    sellingUnitPrice?: number;
    notes?: string | null;
  }
) {
  const order = await tx.order.findFirst({
    where: { id: params.orderId, businessId: params.businessId },
    select: { id: true, status: true },
  });
  if (!order) throw new OrderError("Order not found", 404);
  if (order.status !== "draft") {
    throw new OrderError("Only draft orders can be edited", 409);
  }

  const line = await tx.orderLine.findFirst({
    where: { id: params.lineId, orderId: params.orderId },
  });
  if (!line) throw new OrderError("Line not found", 404);

  const qty = params.quantity ?? Number(line.quantity);
  const price = params.sellingUnitPrice ?? Number(line.sellingUnitPrice);
  if (qty <= 0) throw new OrderError("Quantity must be greater than zero");
  if (price < 0) throw new OrderError("Price must be non-negative");

  const lineTotal = round2(qty * price);

  await tx.orderLine.update({
    where: { id: params.lineId },
    data: {
      quantity: new Prisma.Decimal(qty),
      sellingUnitPrice: dec(price),
      lineTotal: dec(lineTotal),
      notes: params.notes === undefined ? undefined : params.notes,
    },
  });

  await recomputeOrderTotals(tx, params.orderId);
}

export async function removeOrderLine(
  tx: Prisma.TransactionClient,
  params: { businessId: string; orderId: string; lineId: string }
) {
  const order = await tx.order.findFirst({
    where: { id: params.orderId, businessId: params.businessId },
    select: { id: true, status: true },
  });
  if (!order) throw new OrderError("Order not found", 404);
  if (order.status !== "draft") {
    throw new OrderError("Only draft orders can be edited", 409);
  }

  const line = await tx.orderLine.findFirst({
    where: { id: params.lineId, orderId: params.orderId },
    include: { purchaseLinks: true },
  });
  if (!line) throw new OrderError("Line not found", 404);
  if (line.purchaseLinks.length > 0) {
    throw new OrderError("Cannot remove: line has linked purchase orders", 409);
  }

  await tx.orderLine.delete({ where: { id: params.lineId } });
  await recomputeOrderTotals(tx, params.orderId);
}

// ─────────────────────────────────────────────────
// Status transitions
// ─────────────────────────────────────────────────
export async function confirmOrder(
  tx: Prisma.TransactionClient,
  params: { businessId: string; orderId: string }
) {
  const order = await tx.order.findFirst({
    where: { id: params.orderId, businessId: params.businessId },
    include: { lines: true },
  });
  if (!order) throw new OrderError("Order not found", 404);
  if (order.status !== "draft") {
    throw new OrderError(`Cannot confirm order in status "${order.status}"`, 409);
  }
  if (order.lines.length === 0) {
    throw new OrderError("Order has no lines");
  }

  await tx.order.update({
    where: { id: params.orderId },
    data: { status: "confirmed" },
  });
}

export async function cancelOrder(
  tx: Prisma.TransactionClient,
  params: { businessId: string; orderId: string; reason: string }
) {
  const order = await tx.order.findFirst({
    where: { id: params.orderId, businessId: params.businessId },
    include: { purchaseLinks: true, customerPayments: true },
  });
  if (!order) throw new OrderError("Order not found", 404);
  if (order.status === "cancelled" || order.status === "closed") {
    throw new OrderError(`Cannot cancel order in status "${order.status}"`, 409);
  }
  if (order.purchaseLinks.length > 0) {
    throw new OrderError("Cannot cancel: linked purchase orders exist", 409);
  }
  if (order.customerPayments.length > 0) {
    throw new OrderError("Cannot cancel: customer payments exist against this order", 409);
  }

  await tx.order.update({
    where: { id: params.orderId },
    data: {
      status: "cancelled",
      notes: order.notes
        ? `${order.notes}\nCANCELLED: ${params.reason}`
        : `CANCELLED: ${params.reason}`,
    },
  });
}

// ─────────────────────────────────────────────────
// Close order (only from "delivered" or "invoiced")
// ─────────────────────────────────────────────────
export async function closeOrder(
  tx: Prisma.TransactionClient,
  params: { businessId: string; orderId: string }
) {
  const order = await tx.order.findFirst({
    where: { id: params.orderId, businessId: params.businessId },
    select: { id: true, status: true, orderNumber: true },
  });
  if (!order) throw new OrderError("Order not found", 404);
  if (order.status === "closed") {
    throw new OrderError("Order is already closed", 409);
  }
  if (order.status === "cancelled") {
    throw new OrderError("Cannot close a cancelled order", 409);
  }
  if (order.status === "draft" || order.status === "confirmed" || order.status === "ordered") {
    throw new OrderError(
      `Cannot close order in status "${order.status}". Deliver the order first.`,
      409
    );
  }

  // Require a tax invoice before closing (skip if there's already one)
  const saleCount = await tx.sale.count({ where: { orderId: params.orderId } });
  if (saleCount === 0) {
    throw new OrderError(
      "Cannot close order without a tax invoice. Issue one first.",
      409
    );
  }

  await tx.order.update({
    where: { id: params.orderId },
    data: { status: "closed" },
  });

  return { id: order.id, orderNumber: order.orderNumber };
}
