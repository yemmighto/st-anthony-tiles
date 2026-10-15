import { Prisma } from "@prisma/client";
import { round2, dec } from "@/lib/money";

export class PaymentError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

export type RecordPaymentParams = {
  businessId: string;
  customerId: string;
  amount: number;
  method: "cash" | "transfer" | "pos";
  reference?: string;
  notes?: string;
  userId: string;
  idempotencyKey: string;
};

export type RecordPaymentResult = {
  paymentId: string;
  amount: number;
  allocated: {
    kind: "sale" | "opening_balance";
    id: string;
    label: string;
    amount: number;
  }[];
  unallocated: number;
  idempotentReplay: boolean;
};

/**
 * Record a customer payment.
 *
 * Allocation order:
 *   1. Opening balances (oldest first)
 *   2. Unpaid sales (oldest first)
 *   3. Leftover → customer.unallocatedCredit (money on account)
 */
export async function recordCustomerPayment(
  prisma: Prisma.TransactionClient,
  params: RecordPaymentParams
): Promise<RecordPaymentResult> {
  const {
    businessId,
    customerId,
    amount,
    method,
    reference,
    notes,
    userId,
    idempotencyKey,
  } = params;

  if (!Number.isFinite(amount) || amount <= 0) {
    throw new PaymentError("Amount must be greater than zero");
  }

  // ── Idempotency ────────────────────────────────────
  const inserted = await prisma.$executeRaw`
    INSERT INTO "idempotency_keys" ("key", "scope", "userId", "createdAt")
    VALUES (${idempotencyKey}, 'customer_payment', ${userId}, NOW())
    ON CONFLICT ("key") DO NOTHING
  `;

  if (inserted === 0) {
    const existing = await prisma.idempotencyKey.findUnique({
      where: { key: idempotencyKey },
    });
    if (existing?.resultRef) {
      const payment = await prisma.customerPayment.findUniqueOrThrow({
        where: { id: existing.resultRef },
        include: {
          allocations: {
            include: {
              sale: { select: { invoiceNumber: true } },
              openingBalance: { select: { id: true, notes: true } },
            },
          },
        },
      });
      return {
        paymentId: payment.id,
        amount: Number(payment.amount),
        allocated: payment.allocations.map((a) => ({
          kind: a.saleId ? "sale" : "opening_balance",
          id: a.saleId ?? a.openingBalanceId!,
          label: a.sale
            ? a.sale.invoiceNumber
            : `Opening balance${a.openingBalance?.notes ? ` — ${a.openingBalance.notes}` : ""}`,
          amount: Number(a.amountAllocated),
        })),
        unallocated: 0,
        idempotentReplay: true,
      };
    }
    throw new PaymentError("Duplicate request in progress", 409);
  }

  // ── Validate customer ──────────────────────────────
  const customer = await prisma.customer.findFirst({
    where: { id: customerId, businessId },
  });
  if (!customer) throw new PaymentError("Customer not found", 404);

  // ── Load opening balances + unpaid sales ───────────
  const [openingBalances, unpaidSales] = await Promise.all([
    prisma.customerOpeningBalance.findMany({
      where: { customerId, businessId },
      orderBy: { createdAt: "asc" },
      select: { id: true, amount: true, notes: true, createdAt: true },
    }),
    prisma.sale.findMany({
      where: { customerId, status: "finalized", balanceDue: { gt: 0 } },
      orderBy: { createdAt: "asc" },
      select: { id: true, invoiceNumber: true, balanceDue: true },
    }),
  ]);

  let remaining = round2(amount);
  const allocations: {
    saleId?: string;
    openingBalanceId?: string;
    amount: number;
  }[] = [];

  // ── 1. Opening balances first ──────────────────────
  for (const ob of openingBalances) {
    if (remaining <= 0.001) break;
    // Skip fully consumed opening balances (opening balances are consumed via allocations)
    const alreadyAllocated = await prisma.customerPaymentAllocation.aggregate({
      where: { openingBalanceId: ob.id },
      _sum: { amountAllocated: true },
    });
    const consumed = Number(alreadyAllocated._sum.amountAllocated ?? 0);
    const obNet = Number(ob.amount);
    // Only pay down positive opening balances (debts). Negative OBs already act as credit.
    if (obNet <= 0) continue;
    const due = round2(obNet - consumed);
    if (due <= 0.001) continue;

    const take = Math.min(due, remaining);
    if (take > 0.001) {
      allocations.push({ openingBalanceId: ob.id, amount: round2(take) });
      remaining = round2(remaining - take);
    }
  }

  // ── 2. Unpaid invoices ─────────────────────────────
  for (const sale of unpaidSales) {
    if (remaining <= 0.001) break;
    const due = Number(sale.balanceDue);
    const take = Math.min(due, remaining);
    if (take > 0.001) {
      allocations.push({ saleId: sale.id, amount: round2(take) });
      remaining = round2(remaining - take);
    }
  }

  // ── 3. Create payment + allocations ────────────────
  const payment = await prisma.customerPayment.create({
    data: {
      businessId,
      customerId,
      amount: dec(amount),
      method,
      reference: reference || null,
      notes: notes || null,
      receivedBy: userId,
      allocations: {
        create: allocations.map((a) => ({
          saleId: a.saleId ?? null,
          openingBalanceId: a.openingBalanceId ?? null,
          amountAllocated: dec(a.amount),
        })),
      },
    },
  });

  // ── 4. Apply allocations ───────────────────────────
  // Sales: bump paidTotal / reduce balanceDue
  for (const a of allocations) {
    if (!a.saleId) continue;
    const sale = await prisma.sale.findUniqueOrThrow({
      where: { id: a.saleId },
      select: { paidTotal: true, balanceDue: true },
    });
    const newPaid = round2(Number(sale.paidTotal) + a.amount);
    const newBalance = round2(Number(sale.balanceDue) - a.amount);
    await prisma.sale.update({
      where: { id: a.saleId },
      data: {
        paidTotal: dec(newPaid),
        balanceDue: dec(Math.max(0, newBalance)),
      },
    });
  }
  // Opening balances: nothing to mutate — consumption is derived
  // from the sum of allocations on the customer_opening_balances row.

  // ── 5. Leftover → unallocatedCredit ────────────────
  if (remaining > 0.001) {
    await prisma.customer.update({
      where: { id: customerId },
      data: {
        unallocatedCredit: { increment: dec(remaining) },
      },
    });
  }

  // ── 6. Point idempotency at the payment ────────────
  await prisma.idempotencyKey.update({
    where: { key: idempotencyKey },
    data: { resultRef: payment.id },
  });

  return {
    paymentId: payment.id,
    amount,
    allocated: allocations.map((a) => {
      if (a.saleId) {
        const s = unpaidSales.find((x) => x.id === a.saleId);
        return {
          kind: "sale" as const,
          id: a.saleId,
          label: s?.invoiceNumber ?? "",
          amount: a.amount,
        };
      }
      const ob = openingBalances.find((x) => x.id === a.openingBalanceId);
      return {
        kind: "opening_balance" as const,
        id: a.openingBalanceId!,
        label: `Opening balance${ob?.notes ? ` — ${ob.notes}` : ""}`,
        amount: a.amount,
      };
    }),
    unallocated: remaining,
    idempotentReplay: false,
  };
}
