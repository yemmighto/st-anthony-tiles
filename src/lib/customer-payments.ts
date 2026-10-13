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
  allocated: { saleId: string; invoiceNumber: string; amount: number }[];
  unallocated: number;
  idempotentReplay: boolean;
};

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

  // Idempotency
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
            include: { sale: { select: { invoiceNumber: true } } },
          },
        },
      });
      return {
        paymentId: payment.id,
        amount: Number(payment.amount),
        allocated: payment.allocations.map((a) => ({
          saleId: a.saleId,
          invoiceNumber: a.sale.invoiceNumber,
          amount: Number(a.amountAllocated),
        })),
        unallocated: 0,
        idempotentReplay: true,
      };
    }
    throw new PaymentError("Duplicate request in progress", 409);
  }

  // Load customer
  const customer = await prisma.customer.findFirst({
    where: { id: customerId, businessId },
  });
  if (!customer) throw new PaymentError("Customer not found", 404);

  // Load unpaid sales (oldest first)
  const unpaidSales = await prisma.sale.findMany({
    where: {
      customerId,
      status: "finalized",
      balanceDue: { gt: 0 },
    },
    orderBy: { createdAt: "asc" },
    select: { id: true, invoiceNumber: true, balanceDue: true },
  });

  // Allocate
  let remaining = round2(amount);
  const allocations: { saleId: string; amount: number }[] = [];

  for (const sale of unpaidSales) {
    if (remaining <= 0.001) break;
    const due = Number(sale.balanceDue);
    const take = Math.min(due, remaining);
    if (take > 0.001) {
      allocations.push({ saleId: sale.id, amount: round2(take) });
      remaining = round2(remaining - take);
    }
  }

  // Create payment + allocations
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
          saleId: a.saleId,
          amountAllocated: dec(a.amount),
        })),
      },
    },
  });

  // Update each affected sale's paidTotal + balanceDue
  for (const a of allocations) {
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

  // Point idempotency at the payment
  await prisma.idempotencyKey.update({
    where: { key: idempotencyKey },
    data: { resultRef: payment.id },
  });

  return {
    paymentId: payment.id,
    amount,
    allocated: allocations.map((a) => {
      const s = unpaidSales.find((x) => x.id === a.saleId);
      return {
        saleId: a.saleId,
        invoiceNumber: s?.invoiceNumber ?? "",
        amount: a.amount,
      };
    }),
    unallocated: remaining,
    idempotentReplay: false,
  };
}
