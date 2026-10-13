import { Prisma } from "@prisma/client";
import { round2, dec } from "@/lib/money";

export class ExpenseError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

export type CreateExpenseParams = {
  businessId: string;
  locationId: string | null;
  categoryId: string;
  amount: number;
  description: string;
  expenseDate: Date;
  paymentMethod: "cash" | "transfer" | "pos" | "cheque";
  paymentReference?: string;
  attachmentUrl?: string;
  userId: string;
};

export async function createExpense(
  tx: Prisma.TransactionClient,
  params: CreateExpenseParams
) {
  const {
    businessId, locationId, categoryId, amount, description, expenseDate,
    paymentMethod, paymentReference, attachmentUrl, userId,
  } = params;

  if (!Number.isFinite(amount) || amount <= 0) {
    throw new ExpenseError("Amount must be greater than zero");
  }
  if (description.trim().length < 2) {
    throw new ExpenseError("Description is required");
  }

  // Verify category belongs to business
  const category = await tx.expenseCategory.findFirst({
    where: { id: categoryId, businessId },
  });
  if (!category) throw new ExpenseError("Expense category not found");

  // Verify location belongs to business (when provided)
  if (locationId) {
    const location = await tx.location.findFirst({
      where: { id: locationId, businessId },
    });
    if (!location) throw new ExpenseError("Location not found");
  }

  // Increment expense sequence
  const seqRows = await tx.$queryRaw<Array<{ expenseSeq: number }>>`
    UPDATE "businesses" SET "expenseSeq" = "expenseSeq" + 1
    WHERE id = ${businessId}
    RETURNING "expenseSeq"
  `;
  if (!seqRows.length) throw new ExpenseError("Business not found", 500);
  const seq = seqRows[0].expenseSeq;
  const reference = `EXP-${String(seq).padStart(6, "0")}`;

  const expense = await tx.expense.create({
    data: {
      businessId,
      locationId,
      categoryId,
      reference,
      amount: dec(amount),
      description: description.trim(),
      expenseDate,
      paymentMethod,
      paymentReference: paymentReference || null,
      attachmentUrl: attachmentUrl || null,
      status: "pending",
      recordedBy: userId,
    },
  });

  return expense;
}

export type ApproveExpenseParams = {
  businessId: string;
  expenseId: string;
  userId: string;
  action: "approve" | "reject";
  notes?: string;
};

export async function decideExpense(
  tx: Prisma.TransactionClient,
  params: ApproveExpenseParams
) {
  const { businessId, expenseId, userId, action, notes } = params;

  const expense = await tx.expense.findFirst({
    where: { id: expenseId, businessId },
  });
  if (!expense) throw new ExpenseError("Expense not found", 404);
  if (expense.status !== "pending") {
    throw new ExpenseError(`Expense already ${expense.status}`);
  }
  if (expense.recordedBy === userId && action === "approve") {
    // Allow self-approval only if user has explicit permission — we trust the route for that
    // but still track who approved
  }

  const updated = await tx.expense.update({
    where: { id: expenseId },
    data: {
      status: action === "approve" ? "approved" : "rejected",
      approvedBy: userId,
      approvedAt: new Date(),
      approvalNotes: notes || null,
    },
  });

  return updated;
}

/**
 * Sum cash paid out from a shift window (for shift expected-cash computation).
 * Phase 15B will use this.
 */
export async function sumExpensesForShift(
  tx: Prisma.TransactionClient,
  businessId: string,
  locationId: string,
  from: Date,
  to: Date
) {
  const sum = await tx.expense.aggregate({
    where: {
      businessId,
      locationId,
      status: "approved",
      paymentMethod: "cash",
      expenseDate: { gte: from, lte: to },
    },
    _sum: { amount: true },
  });
  return round2(Number(sum._sum.amount ?? 0));
}
