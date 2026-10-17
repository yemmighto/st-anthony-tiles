import { Prisma } from "@prisma/client";
import { round2, dec } from "@/lib/money";

export class OrderLinkError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

// ─────────────────────────────────────────────────
// Recompute costUnitPrice for an order line
// (weighted average if split across multiple POs)
// ─────────────────────────────────────────────────
async function recomputeLineCost(
  tx: Prisma.TransactionClient,
  orderLineId: string
) {
  const line = await tx.orderLine.findUniqueOrThrow({
    where: { id: orderLineId },
    include: { purchaseLinks: true },
  });

  if (line.purchaseLinks.length === 0) {
    await tx.orderLine.update({
      where: { id: orderLineId },
      data: { costUnitPrice: null },
    });
    return;
  }

  let totalCost = 0;
  let totalQty = 0;
  for (const link of line.purchaseLinks) {
    totalCost += Number(link.costPerUnit) * Number(link.quantityLinked);
    totalQty += Number(link.quantityLinked);
  }

  const weighted = totalQty > 0 ? round2(totalCost / totalQty) : null;

  await tx.orderLine.update({
    where: { id: orderLineId },
    data: {
      costUnitPrice: weighted != null ? dec(weighted) : null,
    },
  });
}

// ─────────────────────────────────────────────────
// Recompute all totals on an order
// (mirrors recomputeOrderTotals in src/lib/orders.ts,
//  but reads supplierCostTotal from OrderPurchaseLink)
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
// Create a PO for an order + link every line
// ─────────────────────────────────────────────────
export type CreatePOForOrderParams = {
  businessId: string;
  orderId: string;
  supplierId: string;
  userId: string;
  notes?: string | null;
  lines: {
    productVariantId: string;
    orderedQty: number;
    unitCost: number;
    notes?: string | null;
  }[];
};

export async function createPurchaseOrderForOrder(
  tx: Prisma.TransactionClient,
  params: CreatePOForOrderParams
) {
  const {
    businessId,
    orderId,
    supplierId,
    userId,
    notes,
    lines,
  } = params;

  if (lines.length === 0) {
    throw new OrderLinkError("PO must have at least one line");
  }

  // Validate order
  const order = await tx.order.findFirst({
    where: { id: orderId, businessId },
    include: { lines: true },
  });
  if (!order) throw new OrderLinkError("Order not found", 404);
  if (order.status === "cancelled") {
    throw new OrderLinkError("Cannot add POs to a cancelled order", 409);
  }

  // Validate supplier
  const supplier = await tx.supplier.findFirst({
    where: { id: supplierId, businessId },
    select: { id: true },
  });
  if (!supplier) throw new OrderLinkError("Supplier not found", 404);

  // Validate variants
  const variantIds = Array.from(new Set(lines.map((l) => l.productVariantId)));
  const variants = await tx.productVariant.findMany({
    where: { id: { in: variantIds }, product: { businessId } },
    select: { id: true },
  });
  if (variants.length !== variantIds.length) {
    throw new OrderLinkError("One or more product variants are invalid", 400);
  }

  // Reject if a line is asked to link more than the ordered qty
  const orderedByVariant = new Map<string, number>();
  for (const l of order.lines) {
    orderedByVariant.set(
      l.productVariantId,
      (orderedByVariant.get(l.productVariantId) ?? 0) + Number(l.quantity)
    );
  }
  // Sum existing links per variant
  const existingLinks = await tx.orderPurchaseLink.findMany({
    where: { orderId },
    include: { orderLine: { select: { productVariantId: true } } },
  });
  const alreadyLinkedByVariant = new Map<string, number>();
  for (const link of existingLinks) {
    const key = link.orderLine.productVariantId;
    alreadyLinkedByVariant.set(
      key,
      (alreadyLinkedByVariant.get(key) ?? 0) + Number(link.quantityLinked)
    );
  }

  // Aggregate requested qty per variant
  const requestedByVariant = new Map<string, number>();
  for (const l of lines) {
    requestedByVariant.set(
      l.productVariantId,
      (requestedByVariant.get(l.productVariantId) ?? 0) + l.orderedQty
    );
  }

  for (const [variantId, reqQty] of requestedByVariant.entries()) {
    const ordered = orderedByVariant.get(variantId) ?? 0;
    const alreadyLinked = alreadyLinkedByVariant.get(variantId) ?? 0;
    if (alreadyLinked + reqQty > ordered + 0.001) {
      throw new OrderLinkError(
        `Linking ${reqQty} would exceed the order quantity (ordered ${ordered}, already linked ${alreadyLinked})`,
        400
      );
    }
  }

  // Generate PO number
  const seqRows = await tx.$queryRaw<Array<{ poSeq: number }>>`
    UPDATE "businesses"
    SET "poSeq" = "poSeq" + 1
    WHERE id = ${businessId}
    RETURNING "poSeq"
  `;
  if (!seqRows.length) throw new OrderLinkError("Business not found", 500);
  const orderNumber = `PO-${String(seqRows[0].poSeq).padStart(6, "0")}`;

  // Create PO
  const po = await tx.purchaseOrder.create({
    data: {
      businessId,
      supplierId,
      orderId,
      orderNumber,
      status: "draft",
      notes: notes ?? null,
      // Ship straight to the customer's destination (from the order)
      shippingAddress: order.destinationAddress ?? null,
      shippingState: order.destinationState ?? null,
      createdBy: userId,
      lines: {
        create: lines.map((l) => ({
          productVariantId: l.productVariantId,
          orderedQty: new Prisma.Decimal(l.orderedQty),
          unitCost: dec(l.unitCost),
          notes: l.notes ?? null,
        })),
      },
    },
    include: { lines: true },
  });

  // Link each PO line to the matching order line(s)
  // (basic FIFO: fill the order line that still has remaining qty)
  for (const poLine of po.lines) {
    let remaining = Number(poLine.orderedQty);

    // Find all order lines for this variant, oldest first
    const orderLines = await tx.orderLine.findMany({
      where: { orderId, productVariantId: poLine.productVariantId },
      orderBy: { id: "asc" },
      include: { purchaseLinks: true },
    });

    for (const orderLine of orderLines) {
      if (remaining <= 0.001) break;

      const alreadyLinkedOnLine = orderLine.purchaseLinks.reduce(
        (s, l) => s + Number(l.quantityLinked),
        0
      );
      const stillNeeded = Number(orderLine.quantity) - alreadyLinkedOnLine;
      if (stillNeeded <= 0.001) continue;

      const take = Math.min(stillNeeded, remaining);
      if (take <= 0.001) continue;

      await tx.orderPurchaseLink.create({
        data: {
          orderId,
          orderLineId: orderLine.id,
          purchaseOrderId: po.id,
          purchaseOrderLineId: poLine.id,
          quantityLinked: new Prisma.Decimal(take),
          costPerUnit: dec(Number(poLine.unitCost)),
        },
      });

      await recomputeLineCost(tx, orderLine.id);
      remaining = round2(remaining - take);
    }

    if (remaining > 0.001) {
      // PO line has more qty than order lines need — this is fine, it just
      // means the PO over-orders. The excess is unlinked.
    }
  }

  await refreshOrderTotals(tx, orderId);

  return {
    id: po.id,
    orderNumber: po.orderNumber,
    linesCount: po.lines.length,
  };
}

// ─────────────────────────────────────────────────
// Unlink a PO from an order (only while PO is draft)
// ─────────────────────────────────────────────────
export async function unlinkPurchaseOrder(
  tx: Prisma.TransactionClient,
  params: { businessId: string; orderId: string; purchaseOrderId: string }
) {
  const po = await tx.purchaseOrder.findFirst({
    where: { id: params.purchaseOrderId, businessId: params.businessId },
    include: {
      lines: { include: { orderPurchaseLinks: true } },
      goodsReceipts: { select: { id: true } },
    },
  });
  if (!po) throw new OrderLinkError("Purchase order not found", 404);
  if (po.orderId !== params.orderId) {
    throw new OrderLinkError("This PO is not linked to this order", 400);
  }
  if (po.status !== "draft") {
    throw new OrderLinkError(
      `Cannot unlink a PO in status "${po.status}". Only draft POs can be unlinked.`,
      409
    );
  }
  if (po.goodsReceipts.length > 0) {
    throw new OrderLinkError("Cannot unlink: PO has goods receipts", 409);
  }

  // Capture affected order lines before deleting links
  const affectedOrderLineIds = new Set<string>();
  for (const l of po.lines) {
    for (const link of l.orderPurchaseLinks) {
      affectedOrderLineIds.add(link.orderLineId);
    }
  }

  // Delete links
  await tx.orderPurchaseLink.deleteMany({
    where: { purchaseOrderId: params.purchaseOrderId },
  });

  // Delete PO (cascades to PO lines)
  await tx.purchaseOrder.delete({ where: { id: params.purchaseOrderId } });

  // Recompute costs on affected lines
  for (const lineId of affectedOrderLineIds) {
    await recomputeLineCost(tx, lineId);
  }

  await refreshOrderTotals(tx, params.orderId);
}
