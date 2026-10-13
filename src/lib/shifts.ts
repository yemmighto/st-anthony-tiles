import { Prisma } from "@prisma/client";
import { round2, dec } from "@/lib/money";

export class ShiftError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

// ─────────────────────────────────────────────────
// OPEN
// ─────────────────────────────────────────────────
export type OpenShiftParams = {
  businessId: string;
  locationId: string;
  cashierId: string;
  openingCash: number;
  notes?: string;
};

export async function openShift(tx: Prisma.TransactionClient, params: OpenShiftParams) {
  const { businessId, locationId, cashierId, openingCash, notes } = params;

  if (!Number.isFinite(openingCash) || openingCash < 0) {
    throw new ShiftError("Opening cash must be zero or greater");
  }

  // Check for existing open shift for this cashier
  const existing = await tx.cashierShift.findFirst({
    where: { cashierId, businessId, status: "open" },
  });
  if (existing) {
    throw new ShiftError(
      `You already have an open shift (${existing.shiftNumber}). Close it before opening another.`
    );
  }

  // Verify location belongs to business
  const location = await tx.location.findFirst({
    where: { id: locationId, businessId },
  });
  if (!location) throw new ShiftError("Location not found", 404);

  // Increment shift sequence
  const seqRows = await tx.$queryRaw<Array<{ shiftSeq: number }>>`
    UPDATE "businesses" SET "shiftSeq" = "shiftSeq" + 1
    WHERE id = ${businessId}
    RETURNING "shiftSeq"
  `;
  if (!seqRows.length) throw new ShiftError("Business not found", 500);
  const seq = seqRows[0].shiftSeq;
  const shiftNumber = `SHF-${String(seq).padStart(6, "0")}`;

  const shift = await tx.cashierShift.create({
    data: {
      businessId,
      locationId,
      cashierId,
      shiftNumber,
      status: "open",
      openingCash: dec(openingCash),
      openNotes: notes || null,
    },
  });

  return shift;
}

// ─────────────────────────────────────────────────
// GET CURRENT
// ─────────────────────────────────────────────────
export async function getOpenShift(
  prisma: Prisma.TransactionClient | Prisma.DefaultPrismaClient,
  businessId: string,
  cashierId: string
) {
  return prisma.cashierShift.findFirst({
    where: { businessId, cashierId, status: "open" },
    include: {
      location: { select: { id: true, name: true, code: true } },
    },
  });
}

// ─────────────────────────────────────────────────
// EXPECTED CASH CALCULATION
// ─────────────────────────────────────────────────
export type ShiftBreakdown = {
  openingCash: number;
  cashSales: number;
  cashCustomerPayments: number;
  cashExpenses: number;
  salesCount: number;
  paymentsCount: number;
  expensesCount: number;
  expected: number;
};

export async function computeShiftBreakdown(
  tx: Prisma.TransactionClient | Prisma.DefaultPrismaClient,
  shift: { id: string; businessId: string; locationId: string; cashierId: string; openingCash: Prisma.Decimal; openedAt: Date; closedAt: Date | null }
): Promise<ShiftBreakdown> {
  const from = shift.openedAt;
  const to = shift.closedAt ?? new Date();

  // Cash sales
  const salesAgg = await tx.salePayment.aggregate({
    where: {
      method: "cash",
      sale: {
        businessId: shift.businessId,
        locationId: shift.locationId,
        cashierId: shift.cashierId,
        status: "finalized",
        createdAt: { gte: from, lte: to },
      },
    },
    _sum: { amount: true },
    _count: { _all: true },
  });
  const cashSales = round2(Number(salesAgg._sum.amount ?? 0));

  // Cash customer payments received by this cashier
  const paymentsAgg = await tx.customerPayment.aggregate({
    where: {
      businessId: shift.businessId,
      receivedBy: shift.cashierId,
      method: "cash",
      createdAt: { gte: from, lte: to },
    },
    _sum: { amount: true },
    _count: { _all: true },
  });
  const cashCustomerPayments = round2(Number(paymentsAgg._sum.amount ?? 0));

  // Approved cash expenses recorded by this cashier
  const expensesAgg = await tx.expense.aggregate({
    where: {
      businessId: shift.businessId,
      recordedBy: shift.cashierId,
      paymentMethod: "cash",
      status: "approved",
      createdAt: { gte: from, lte: to },
    },
    _sum: { amount: true },
    _count: { _all: true },
  });
  const cashExpenses = round2(Number(expensesAgg._sum.amount ?? 0));

  const openingCash = Number(shift.openingCash);
  const expected = round2(openingCash + cashSales + cashCustomerPayments - cashExpenses);

  return {
    openingCash,
    cashSales,
    cashCustomerPayments,
    cashExpenses,
    salesCount: salesAgg._count._all,
    paymentsCount: paymentsAgg._count._all,
    expensesCount: expensesAgg._count._all,
    expected,
  };
}

// ─────────────────────────────────────────────────
// CLOSE
// ─────────────────────────────────────────────────
export type CloseShiftParams = {
  businessId: string;
  shiftId: string;
  userId: string;
  actualCash: number;
  notes?: string;
};

export async function closeShift(tx: Prisma.TransactionClient, params: CloseShiftParams) {
  const { businessId, shiftId, userId, actualCash, notes } = params;

  if (!Number.isFinite(actualCash) || actualCash < 0) {
    throw new ShiftError("Actual cash must be zero or greater");
  }

  const shift = await tx.cashierShift.findFirst({
    where: { id: shiftId, businessId },
  });
  if (!shift) throw new ShiftError("Shift not found", 404);
  if (shift.status !== "open") throw new ShiftError(`Shift is already ${shift.status}`);
  if (shift.cashierId !== userId) {
    throw new ShiftError("You can only close your own shift", 403);
  }

  // Snapshot closedAt to freeze the window
  const now = new Date();
  const breakdown = await computeShiftBreakdown(tx, { ...shift, closedAt: now });
  const variance = round2(actualCash - breakdown.expected);

  const updated = await tx.cashierShift.update({
    where: { id: shift.id },
    data: {
      status: "closed",
      closedAt: now,
      expectedClosingCash: dec(breakdown.expected),
      actualClosingCash: dec(actualCash),
      variance: dec(variance),
      closeNotes: notes || null,
    },
  });

  return { shift: updated, breakdown, variance };
}

// ─────────────────────────────────────────────────
// REVIEW
// ─────────────────────────────────────────────────
export type ReviewShiftParams = {
  businessId: string;
  shiftId: string;
  userId: string;
  action: "approve" | "reject";
  notes?: string;
};

export async function reviewShift(tx: Prisma.TransactionClient, params: ReviewShiftParams) {
  const { businessId, shiftId, userId, action, notes } = params;

  const shift = await tx.cashierShift.findFirst({
    where: { id: shiftId, businessId },
  });
  if (!shift) throw new ShiftError("Shift not found", 404);
  if (shift.status !== "closed") {
    throw new ShiftError(`Only closed shifts can be reviewed (current: ${shift.status})`);
  }

  const updated = await tx.cashierShift.update({
    where: { id: shift.id },
    data: {
      status: "reviewed",
      reviewedBy: userId,
      reviewedAt: new Date(),
      reviewAction: action,
      reviewNotes: notes || null,
    },
  });

  return updated;
}
