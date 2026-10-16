import { Prisma } from "@prisma/client";
import { round2, dec } from "@/lib/money";

/**
 * Errors thrown by opening-balance operations. Mapped to HTTP codes
 * by the API routes via handleError-style try/catch.
 */
export class OpeningBalanceError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

// ─────────────────────────────────────────────────
// CUSTOMER opening balances
// ─────────────────────────────────────────────────

export type CreateCustomerOpeningBalanceParams = {
  businessId: string;
  customerId: string;
  amount: number;          // may be negative (overpayment / credit)
  asOfDate?: Date | null;
  notes?: string | null;
  userId: string;
};

export async function createCustomerOpeningBalance(
  tx: Prisma.TransactionClient,
  params: CreateCustomerOpeningBalanceParams
) {
  const { businessId, customerId, amount, asOfDate, notes, userId } = params;

  if (!Number.isFinite(amount) || amount <= 0) {
    throw new OpeningBalanceError(
      "Opening balance must be a positive number. If the customer has overpaid, use the Record Payment flow instead (it credits their account automatically)."
    );
  }

  const customer = await tx.customer.findFirst({
    where: { id: customerId, businessId },
    select: { id: true, name: true },
  });
  if (!customer) throw new OpeningBalanceError("Customer not found", 404);

  const record = await tx.customerOpeningBalance.create({
    data: {
      businessId,
      customerId,
      amount: dec(amount),
      asOfDate: asOfDate ?? null,
      notes: notes ?? null,
      createdBy: userId,
    },
  });

  return { id: record.id, amount: Number(record.amount) };
}

export async function deleteCustomerOpeningBalance(
  tx: Prisma.TransactionClient,
  params: {
    businessId: string;
    id: string;
    reason: string;
    userId: string;
  }
) {
  const { businessId, id, reason } = params;

  const existing = await tx.customerOpeningBalance.findFirst({
    where: { id, businessId },
    include: { paymentAllocations: { select: { id: true } } },
  });
  if (!existing) throw new OpeningBalanceError("Opening balance not found", 404);

  if (existing.paymentAllocations.length > 0) {
    throw new OpeningBalanceError(
      "Cannot delete: payments have already been allocated to this opening balance",
      409
    );
  }

  await tx.customerOpeningBalance.delete({ where: { id } });
  return { id: existing.id, amount: Number(existing.amount), reason };
}

// ─────────────────────────────────────────────────
// SUPPLIER opening balances
// ─────────────────────────────────────────────────

export type CreateSupplierOpeningBalanceParams = {
  businessId: string;
  supplierId: string;
  amount: number;
  asOfDate?: Date | null;
  notes?: string | null;
  userId: string;
};

export async function createSupplierOpeningBalance(
  tx: Prisma.TransactionClient,
  params: CreateSupplierOpeningBalanceParams
) {
  const { businessId, supplierId, amount, asOfDate, notes, userId } = params;

  if (!Number.isFinite(amount) || amount <= 0) {
    throw new OpeningBalanceError(
      "Opening balance must be a positive number. If you have overpaid the supplier, use the Pay Supplier flow instead (it credits their account automatically)."
    );
  }

  const supplier = await tx.supplier.findFirst({
    where: { id: supplierId, businessId },
    select: { id: true, name: true },
  });
  if (!supplier) throw new OpeningBalanceError("Supplier not found", 404);

  const record = await tx.supplierOpeningBalance.create({
    data: {
      businessId,
      supplierId,
      amount: dec(amount),
      asOfDate: asOfDate ?? null,
      notes: notes ?? null,
      createdBy: userId,
    },
  });

  return { id: record.id, amount: Number(record.amount) };
}

export async function deleteSupplierOpeningBalance(
  tx: Prisma.TransactionClient,
  params: {
    businessId: string;
    id: string;
    reason: string;
    userId: string;
  }
) {
  const { businessId, id, reason } = params;

  const existing = await tx.supplierOpeningBalance.findFirst({
    where: { id, businessId },
    include: { paymentAllocations: { select: { id: true } } },
  });
  if (!existing) throw new OpeningBalanceError("Opening balance not found", 404);

  if (existing.paymentAllocations.length > 0) {
    throw new OpeningBalanceError(
      "Cannot delete: payments have already been allocated to this opening balance",
      409
    );
  }

  await tx.supplierOpeningBalance.delete({ where: { id } });
  return { id: existing.id, amount: Number(existing.amount), reason };
}

// ─────────────────────────────────────────────────
// BALANCE COMPUTATION
// ─────────────────────────────────────────────────

/**
 * Compute a customer's net balance (what they owe us; negative = we owe them).
 *
 *   = sum(opening balances)                            (positive → they owe)
 *   + sum(unpaid sale.balanceDue)                      (what's outstanding on invoices)
 *   − sum(open credit notes remaining)                 (returns credit not yet consumed)
 *   − customer.unallocatedCredit                       (extra money they've already paid)
 */
export async function computeCustomerBalance(
  tx: Prisma.TransactionClient | Prisma.DefaultPrismaClient,
  businessId: string,
  customerId: string
): Promise<number> {
  const [customer, openingAgg, salesAgg, creditNotesAgg] = await Promise.all([
    tx.customer.findFirst({
      where: { id: customerId, businessId },
      select: { unallocatedCredit: true },
    }),
    tx.customerOpeningBalance.aggregate({
      where: { customerId, businessId },
      _sum: { amount: true },
    }),
    tx.sale.aggregate({
      where: { customerId, businessId, status: "finalized", balanceDue: { gt: 0 } },
      _sum: { balanceDue: true },
    }),
    tx.customerCreditNote.aggregate({
      where: { customerId, businessId, status: "open" },
      _sum: { remaining: true },
    }),
  ]);

  const opening = Number(openingAgg._sum.amount ?? 0);
  const sales = Number(salesAgg._sum.balanceDue ?? 0);
  const credits = Number(creditNotesAgg._sum.remaining ?? 0);
  const unallocated = Number(customer?.unallocatedCredit ?? 0);

  return round2(opening + sales - credits - unallocated);
}

/**
 * Compute a supplier's net balance (what we owe them; negative = they owe us).
 */
export async function computeSupplierBalance(
  tx: Prisma.TransactionClient | Prisma.DefaultPrismaClient,
  businessId: string,
  supplierId: string
): Promise<number> {
  const [supplier, openingAgg, receiptsAgg, creditNotesAgg] = await Promise.all([
    tx.supplier.findFirst({
      where: { id: supplierId, businessId },
      select: { unallocatedCredit: true },
    }),
    tx.supplierOpeningBalance.aggregate({
      where: { supplierId, businessId },
      _sum: { amount: true },
    }),
    tx.goodsReceipt.aggregate({
      where: { supplierId, businessId, status: "confirmed", balanceDue: { gt: 0 } },
      _sum: { balanceDue: true },
    }),
    tx.supplierCreditNote.aggregate({
      where: { supplierId, businessId, status: "open" },
      _sum: { remaining: true },
    }),
  ]);

  const opening = Number(openingAgg._sum.amount ?? 0);
  const receipts = Number(receiptsAgg._sum.balanceDue ?? 0);
  const credits = Number(creditNotesAgg._sum.remaining ?? 0);
  const unallocated = Number(supplier?.unallocatedCredit ?? 0);

  return round2(opening + receipts - credits - unallocated);
}
