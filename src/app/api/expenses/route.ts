import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getAuthContext, requirePermission } from "@/lib/rbac";
import { createExpense, ExpenseError } from "@/lib/expenses";
import { writeAudit } from "@/lib/audit";
import { notifyApprovalNeeded } from "@/lib/notification-hooks";
import { ok, created, fail, handleError } from "@/lib/api";

const createSchema = z.object({
  locationId: z.string().uuid().nullable().optional(),
  categoryId: z.string().uuid(),
  amount: z.coerce.number().positive(),
  description: z.string().min(2),
  expenseDate: z.string(),
  paymentMethod: z.enum(["cash", "transfer", "pos", "cheque"]),
  paymentReference: z.string().optional(),
  attachmentUrl: z.string().optional(),
});

export async function GET(req: NextRequest) {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "expenses.view");

    const sp = req.nextUrl.searchParams;
    const locationId = sp.get("locationId") || undefined;
    const categoryId = sp.get("categoryId") || undefined;
    const status = sp.get("status") || undefined;
    const from = sp.get("from") || undefined;
    const to = sp.get("to") || undefined;

    const allowedLocationIds = ctx.locationIds;

    const expenses = await prisma.expense.findMany({
      where: {
        businessId: ctx.session.businessId,
        AND: [
          {
            OR: [
              { locationId: null },
              { locationId: { in: allowedLocationIds } },
            ],
          },
          locationId ? { locationId } : {},
          categoryId ? { categoryId } : {},
          status ? { status } : {},
          from || to
            ? {
                expenseDate: {
                  ...(from ? { gte: new Date(from) } : {}),
                  ...(to ? { lte: new Date(to) } : {}),
                },
              }
            : {},
        ],
      },
      include: {
        category: { select: { id: true, name: true } },
        location: { select: { id: true, name: true, code: true } },
        recordedByUser: { select: { name: true } },
        approvedByUser: { select: { name: true } },
      },
      orderBy: [{ expenseDate: "desc" }, { createdAt: "desc" }],
      take: 300,
    });

    const total = expenses
      .filter((e) => e.status === "approved")
      .reduce((s, e) => s + Number(e.amount), 0);

    return ok({
      expenses: expenses.map((e) => ({
        id: e.id,
        reference: e.reference,
        amount: Number(e.amount),
        description: e.description,
        expenseDate: e.expenseDate,
        paymentMethod: e.paymentMethod,
        paymentReference: e.paymentReference,
        status: e.status,
        category: e.category,
        location: e.location,
        recordedBy: e.recordedByUser.name,
        approvedBy: e.approvedByUser?.name ?? null,
        approvedAt: e.approvedAt,
        approvalNotes: e.approvalNotes,
        createdAt: e.createdAt,
      })),
      totalApproved: total,
    });
  } catch (e) {
    return handleError(e);
  }
}

export async function POST(req: NextRequest) {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "expenses.create");
    const input = createSchema.parse(await req.json());

    if (input.locationId && !ctx.locationIds.includes(input.locationId)) {
      return fail("No access to this location", 403);
    }

    try {
      const expense = await prisma.$transaction(async (tx) =>
        createExpense(tx, {
          businessId: ctx.session.businessId,
          locationId: input.locationId || null,
          categoryId: input.categoryId,
          amount: input.amount,
          description: input.description,
          expenseDate: new Date(input.expenseDate),
          paymentMethod: input.paymentMethod,
          paymentReference: input.paymentReference,
          attachmentUrl: input.attachmentUrl,
          userId: ctx.session.userId,
        })
      );

      // Notify approvers
      try {
        await notifyApprovalNeeded(prisma, {
          businessId: ctx.session.businessId,
          permissionKey: "expenses.approve",
          type: "approval_needed",
          title: `Expense awaiting approval: ${expense.reference}`,
          message: `${ctx.session.name} recorded ₦${input.amount.toLocaleString()} for "${input.description}".`,
          link: `/expenses`,
        });
      } catch (e) {
        console.error("[notifications] expense approval hook failed:", e);
      }

      await writeAudit({
        businessId: ctx.session.businessId,
        userId: ctx.session.userId,
        action: "expense.create",
        entityType: "Expense",
        entityId: expense.id,
        afterData: { reference: expense.reference, amount: input.amount },
      });

      return created({
        id: expense.id,
        reference: expense.reference,
      });
    } catch (e) {
      if (e instanceof ExpenseError) return fail(e.message, e.status);
      throw e;
    }
  } catch (e) {
    return handleError(e);
  }
}
