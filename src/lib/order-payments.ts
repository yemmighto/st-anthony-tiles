import { Prisma } from "@prisma/client";
import { round2, dec } from "@/lib/money";

export class OrderPaymentError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

// ─────────────────────────────────────────────────
// Refresh order totals (same logic used in
// order-purchase-links.ts and order-deliveries.ts)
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
// Customer payment against an order
// ─────────────────────────────────────────────────
export type RecordOrderCustomerPaymentParams = {
  businessId: string;
  orderId: string;
  customerId: string;
  amount: number;
  method: "cash" | "transfer" | "pos";
  reference?: string | null;
  notes?: string | null;
  userId: string;
  idempotencyKey: string;
};

export async function recordOrderCustomerPayment(
  tx: Prisma.TransactionClient,
  params: RecordOrderCustomerPaymentParams
) {
  const {
    businessId,
    orderId,
    customerId,
    amount,
    method,
    reference,
    notes,
    userId,
    idempotencyKey,
  } = params;

  if (!Number.isFinite(amount) || amount <= 0) {
    throw new OrderPaymentError("Amount must be greater than zero");
  }

  // Idempotency
  const inserted = await tx.$executeRaw`
    INSERT INTO "idempotency_keys" ("key", "scope", "userId", "createdAt")
    VALUES (${idempotencyKey}, 'order_customer_payment', ${userId}, NOW())
    ON CONFLICT ("key") DO NOTHING
  `;

  if (inserted === 0) {
    const existing = await tx.idempotencyKey.findUnique({
      where: { key: idempotencyKey },
    });
    if (existing?.resultRef) {
      const p = await tx.customerPayment.findUniqueOrThrow({
        where: { id: existing.resultRef },
      });
      return {
        paymentId: p.id,
        amount: Number(p.amount),
        idempotentReplay: true,
      };
    }
    throw new OrderPaymentError("Duplicate request in progress", 409);
  }

  // Validate order + customer match
  const order = await tx.order.findFirst({
    where: { id: orderId, businessId },
    select: { id: true, customerId: true, status: true, invoiceTotal: true },
  });
  if (!order) throw new OrderPaymentError("Order not found", 404);
  if (order.customerId !== customerId) {
    throw new OrderPaymentError("Customer does not match this order", 400);
  }
  if (order.status === "cancelled") {
    throw new OrderPaymentError("Cannot record payment for a cancelled order", 409);
  }

  // Compute how much of this payment settles the order balance vs. excess
  // that goes to the customer's unallocated credit for future orders.
  const alreadyPaidAgg = await tx.customerPayment.aggregate({
    where: { orderId, businessId },
    _sum: { amount: true },
  });
  const alreadyPaid = Number(alreadyPaidAgg._sum.amount ?? 0);
  const invoiceTotal = Number(order.invoiceTotal);
  const balanceBefore = round2(invoiceTotal - alreadyPaid);
  const excessToCredit =
    balanceBefore > 0.001 ? Math.max(0, round2(amount - balanceBefore)) : round2(amount);

  const payment = await tx.customerPayment.create({
    data: {
      businessId,
      customerId,
      orderId,
      amount: dec(amount),
      method,
      reference: reference || null,
      notes: notes || null,
      receivedBy: userId,
    },
  });

  // Excess becomes customer credit for future orders
  if (excessToCredit > 0.001) {
    await tx.customer.update({
      where: { id: customerId },
      data: { unallocatedCredit: { increment: dec(excessToCredit) } },
    });
  }

  await tx.idempotencyKey.update({
    where: { key: idempotencyKey },
    data: { resultRef: payment.id },
  });

  await refreshOrderTotals(tx, orderId);

  return {
    paymentId: payment.id,
    amount,
    excessCredited: excessToCredit,
    idempotentReplay: false,
  };
}

// ─────────────────────────────────────────────────
// Supplier payment against an order (optionally tied to a PO)
// ─────────────────────────────────────────────────
export type RecordOrderSupplierPaymentParams = {
  businessId: string;
  orderId: string;
  supplierId: string;
  amount: number;
  method: "cash" | "transfer" | "pos" | "cheque";
  reference?: string | null;
  notes?: string | null;
  userId: string;
  idempotencyKey: string;
};

export async function recordOrderSupplierPayment(
  tx: Prisma.TransactionClient,
  params: RecordOrderSupplierPaymentParams
) {
  const {
    businessId,
    orderId,
    supplierId,
    amount,
    method,
    reference,
    notes,
    userId,
    idempotencyKey,
  } = params;

  if (!Number.isFinite(amount) || amount <= 0) {
    throw new OrderPaymentError("Amount must be greater than zero");
  }

  const inserted = await tx.$executeRaw`
    INSERT INTO "idempotency_keys" ("key", "scope", "userId", "createdAt")
    VALUES (${idempotencyKey}, 'order_supplier_payment', ${userId}, NOW())
    ON CONFLICT ("key") DO NOTHING
  `;

  if (inserted === 0) {
    const existing = await tx.idempotencyKey.findUnique({
      where: { key: idempotencyKey },
    });
    if (existing?.resultRef) {
      const p = await tx.supplierPayment.findUniqueOrThrow({
        where: { id: existing.resultRef },
      });
      return {
        paymentId: p.id,
        amount: Number(p.amount),
        idempotentReplay: true,
      };
    }
    throw new OrderPaymentError("Duplicate request in progress", 409);
  }

  const order = await tx.order.findFirst({
    where: { id: orderId, businessId },
    select: { id: true, status: true, purchaseOrders: { select: { supplierId: true } } },
  });
  if (!order) throw new OrderPaymentError("Order not found", 404);
  if (order.status === "cancelled") {
    throw new OrderPaymentError("Cannot record payment for a cancelled order", 409);
  }

  // Supplier must be one of the suppliers linked via POs on this order
  const linkedSuppliers = order.purchaseOrders.map((po) => po.supplierId);
  if (linkedSuppliers.length > 0 && !linkedSuppliers.includes(supplierId)) {
    throw new OrderPaymentError(
      "Supplier is not linked to this order via any purchase order",
      400
    );
  }

  const payment = await tx.supplierPayment.create({
    data: {
      businessId,
      supplierId,
      orderId,
      amount: dec(amount),
      method,
      reference: reference || null,
      notes: notes || null,
      paidBy: userId,
    },
  });

  await tx.idempotencyKey.update({
    where: { key: idempotencyKey },
    data: { resultRef: payment.id },
  });

  await refreshOrderTotals(tx, orderId);

  return {
    paymentId: payment.id,
    amount,
    idempotentReplay: false,
  };
}

// ─────────────────────────────────────────────────
// Apply unallocated customer credit to outstanding debts
// Order: opening balances → unpaid sales → unpaid orders
// Every application creates a CustomerPayment (method="credit")
// for a full audit trail.
// ─────────────────────────────────────────────────
export type ApplyCustomerCreditResult = {
  totalApplied: number;
  appliedTo: {
    kind: "opening_balance" | "sale" | "order";
    id: string;
    label: string;
    amount: number;
  }[];
  remainingCredit: number;
};

export async function applyCustomerCredit(
  tx: Prisma.TransactionClient,
  params: { businessId: string; customerId: string; userId: string }
): Promise<ApplyCustomerCreditResult> {
  const { businessId, customerId, userId } = params;

  const customer = await tx.customer.findFirst({
    where: { id: customerId, businessId },
    select: { id: true, unallocatedCredit: true },
  });
  if (!customer) throw new OrderPaymentError("Customer not found", 404);

  let credit = round2(Number(customer.unallocatedCredit));
  if (credit <= 0.001) {
    return { totalApplied: 0, appliedTo: [], remainingCredit: 0 };
  }

  const appliedTo: ApplyCustomerCreditResult["appliedTo"] = [];

  // ── 1. Opening balances (oldest first) ─────────────
  const openingBalances = await tx.customerOpeningBalance.findMany({
    where: { customerId, businessId },
    orderBy: { createdAt: "asc" },
    include: { paymentAllocations: true },
  });

  for (const ob of openingBalances) {
    if (credit <= 0.001) break;
    const obAmount = Number(ob.amount);
    if (obAmount <= 0) continue; // skip credit-side opening balances
    const allocated = ob.paymentAllocations.reduce(
      (s, a) => s + Number(a.amountAllocated),
      0
    );
    const due = round2(obAmount - allocated);
    if (due <= 0.001) continue;

    const take = Math.min(due, credit);
    if (take <= 0.001) continue;

    const payment = await tx.customerPayment.create({
      data: {
        businessId,
        customerId,
        amount: dec(take),
        method: "credit",
        reference: "Applied from unallocated credit",
        notes: `Auto-applied to opening balance`,
        receivedBy: userId,
        allocations: {
          create: [{ openingBalanceId: ob.id, amountAllocated: dec(take) }],
        },
      },
    });

    appliedTo.push({
      kind: "opening_balance",
      id: ob.id,
      label: ob.notes || `Opening balance from ${ob.createdAt.toISOString().slice(0, 10)}`,
      amount: take,
    });

    credit = round2(credit - take);
  }

  // ── 2. Unpaid sales (oldest first) ─────────────────
  if (credit > 0.001) {
    const unpaidSales = await tx.sale.findMany({
      where: {
        customerId,
        businessId,
        status: "finalized",
        balanceDue: { gt: 0 },
      },
      orderBy: { createdAt: "asc" },
    });

    for (const sale of unpaidSales) {
      if (credit <= 0.001) break;
      const due = Number(sale.balanceDue);
      if (due <= 0.001) continue;

      const take = Math.min(due, credit);
      if (take <= 0.001) continue;

      await tx.customerPayment.create({
        data: {
          businessId,
          customerId,
          amount: dec(take),
          method: "credit",
          reference: "Applied from unallocated credit",
          notes: `Auto-applied to sale ${sale.invoiceNumber}`,
          receivedBy: userId,
          allocations: {
            create: [{ saleId: sale.id, amountAllocated: dec(take) }],
          },
        },
      });

      const newPaid = round2(Number(sale.paidTotal) + take);
      const newBalance = round2(Number(sale.balanceDue) - take);
      await tx.sale.update({
        where: { id: sale.id },
        data: {
          paidTotal: dec(newPaid),
          balanceDue: dec(Math.max(0, newBalance)),
        },
      });

      appliedTo.push({
        kind: "sale",
        id: sale.id,
        label: sale.invoiceNumber,
        amount: take,
      });

      credit = round2(credit - take);
    }
  }

  // ── 3. Unpaid orders (oldest first) ────────────────
  if (credit > 0.001) {
    const unpaidOrders = await tx.order.findMany({
      where: {
        customerId,
        businessId,
        status: { not: "cancelled" },
      },
      include: {
        customerPayments: { select: { amount: true } },
      },
      orderBy: { createdAt: "asc" },
    });

    for (const order of unpaidOrders) {
      if (credit <= 0.001) break;
      const invoiceTotal = Number(order.invoiceTotal);
      if (invoiceTotal <= 0.001) continue;

      const alreadyPaid = order.customerPayments.reduce(
        (s, p) => s + Number(p.amount),
        0
      );
      const due = round2(invoiceTotal - alreadyPaid);
      if (due <= 0.001) continue;

      const take = Math.min(due, credit);
      if (take <= 0.001) continue;

      await tx.customerPayment.create({
        data: {
          businessId,
          customerId,
          orderId: order.id,
          amount: dec(take),
          method: "credit",
          reference: "Applied from unallocated credit",
          notes: `Auto-applied to order ${order.orderNumber}`,
          receivedBy: userId,
        },
      });

      appliedTo.push({
        kind: "order",
        id: order.id,
        label: order.orderNumber,
        amount: take,
      });

      credit = round2(credit - take);

      // Refresh the order totals for this order
      await refreshOrderTotals(tx, order.id);
    }
  }

  // ── 4. Persist remaining credit ────────────────────
  if (credit <= 0.001) {
    await tx.customer.update({
      where: { id: customerId },
      data: { unallocatedCredit: dec(0) },
    });
  } else {
    await tx.customer.update({
      where: { id: customerId },
      data: { unallocatedCredit: dec(credit) },
    });
  }

  const totalApplied = round2(
    appliedTo.reduce((s, a) => s + a.amount, 0)
  );

  return { totalApplied, appliedTo, remainingCredit: credit };
}
