import { Prisma } from "@prisma/client";
import { round2, dec } from "@/lib/money";
import { refreshOrderTotals } from "@/lib/order-totals";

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

// ─────────────────────────────────────────────────
// Apply supplier unallocated credit to outstanding payables
// Order: opening balances → unpaid goods receipts → unpaid orders
// Every application creates a SupplierPayment (method="credit")
// ─────────────────────────────────────────────────
export type ApplySupplierCreditResult = {
  totalApplied: number;
  appliedTo: {
    kind: "opening_balance" | "goods_receipt" | "order";
    id: string;
    label: string;
    amount: number;
  }[];
  remainingCredit: number;
};

export async function applySupplierCredit(
  tx: Prisma.TransactionClient,
  params: { businessId: string; supplierId: string; userId: string }
): Promise<ApplySupplierCreditResult> {
  const { businessId, supplierId, userId } = params;

  const supplier = await tx.supplier.findFirst({
    where: { id: supplierId, businessId },
    select: { id: true, unallocatedCredit: true },
  });
  if (!supplier) throw new OrderPaymentError("Supplier not found", 404);

  let credit = round2(Number(supplier.unallocatedCredit));
  if (credit <= 0.001) {
    return { totalApplied: 0, appliedTo: [], remainingCredit: 0 };
  }

  const appliedTo: ApplySupplierCreditResult["appliedTo"] = [];

  // ── 1. Opening balances (oldest first) ─────────────
  const openingBalances = await tx.supplierOpeningBalance.findMany({
    where: { supplierId, businessId },
    orderBy: { createdAt: "asc" },
    include: { paymentAllocations: true },
  });

  for (const ob of openingBalances) {
    if (credit <= 0.001) break;
    const obAmount = Number(ob.amount);
    if (obAmount <= 0) continue;
    const allocated = ob.paymentAllocations.reduce(
      (s, a) => s + Number(a.amountAllocated),
      0
    );
    const due = round2(obAmount - allocated);
    if (due <= 0.001) continue;

    const take = Math.min(due, credit);
    if (take <= 0.001) continue;

    await tx.supplierPayment.create({
      data: {
        businessId,
        supplierId,
        amount: dec(take),
        method: "credit",
        reference: "Applied from unallocated credit",
        notes: "Auto-applied to opening balance",
        paidBy: userId,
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

  // ── 2. Unpaid goods receipts (oldest first) ───────
  if (credit > 0.001) {
    const unpaidReceipts = await tx.goodsReceipt.findMany({
      where: {
        supplierId,
        businessId,
        status: "confirmed",
        balanceDue: { gt: 0 },
      },
      orderBy: { confirmedAt: "asc" },
    });

    for (const r of unpaidReceipts) {
      if (credit <= 0.001) break;
      const due = Number(r.balanceDue);
      if (due <= 0.001) continue;

      const take = Math.min(due, credit);
      if (take <= 0.001) continue;

      await tx.supplierPayment.create({
        data: {
          businessId,
          supplierId,
          amount: dec(take),
          method: "credit",
          reference: "Applied from unallocated credit",
          notes: `Auto-applied to receipt ${r.receiptNumber}`,
          paidBy: userId,
          allocations: {
            create: [{ goodsReceiptId: r.id, amountAllocated: dec(take) }],
          },
        },
      });

      const newPaid = round2(Number(r.paidTotal) + take);
      const newBalance = round2(Number(r.balanceDue) - take);
      await tx.goodsReceipt.update({
        where: { id: r.id },
        data: {
          paidTotal: dec(newPaid),
          balanceDue: dec(Math.max(0, newBalance)),
        },
      });

      appliedTo.push({
        kind: "goods_receipt",
        id: r.id,
        label: r.receiptNumber,
        amount: take,
      });

      credit = round2(credit - take);
    }
  }

  // ── 3. Unpaid orders (with outstanding supplier cost) ─
  if (credit > 0.001) {
    const orders = await tx.order.findMany({
      where: {
        businessId,
        status: { not: "cancelled" },
        purchaseOrders: { some: { supplierId } },
      },
      include: {
        supplierPayments: {
          where: { supplierId },
          select: { amount: true },
        },
        purchaseLinks: {
          where: { purchaseOrder: { supplierId } },
          select: { costPerUnit: true, quantityLinked: true },
        },
      },
      orderBy: { createdAt: "asc" },
    });

    for (const order of orders) {
      if (credit <= 0.001) break;

      const orderCostForSupplier = order.purchaseLinks.reduce(
        (s, l) => s + Number(l.costPerUnit) * Number(l.quantityLinked),
        0
      );
      if (orderCostForSupplier <= 0.001) continue;

      const alreadyPaid = order.supplierPayments.reduce(
        (s, p) => s + Number(p.amount),
        0
      );
      const due = round2(orderCostForSupplier - alreadyPaid);
      if (due <= 0.001) continue;

      const take = Math.min(due, credit);
      if (take <= 0.001) continue;

      await tx.supplierPayment.create({
        data: {
          businessId,
          supplierId,
          orderId: order.id,
          amount: dec(take),
          method: "credit",
          reference: "Applied from unallocated credit",
          notes: `Auto-applied to order ${order.orderNumber}`,
          paidBy: userId,
        },
      });

      appliedTo.push({
        kind: "order",
        id: order.id,
        label: order.orderNumber,
        amount: take,
      });

      credit = round2(credit - take);

      await refreshOrderTotals(tx, order.id);
    }
  }

  // ── 4. Persist remaining credit ────────────────────
  await tx.supplier.update({
    where: { id: supplierId },
    data: { unallocatedCredit: dec(Math.max(0, credit)) },
  });

  const totalApplied = round2(appliedTo.reduce((s, a) => s + a.amount, 0));

  return { totalApplied, appliedTo, remainingCredit: credit };
}
