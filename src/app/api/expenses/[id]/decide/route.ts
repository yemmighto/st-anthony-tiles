import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getAuthContext, requirePermission } from "@/lib/rbac";
import { decideExpense, ExpenseError } from "@/lib/expenses";
import { writeAudit } from "@/lib/audit";
import { ok, fail, handleError } from "@/lib/api";

const schema = z.object({
  action: z.enum(["approve", "reject"]),
  notes: z.string().optional(),
});

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "expenses.approve");
    const { id } = await params;
    const input = schema.parse(await req.json());

    try {
      const expense = await prisma.$transaction(async (tx) =>
        decideExpense(tx, {
          businessId: ctx.session.businessId,
          expenseId: id,
          userId: ctx.session.userId,
          action: input.action,
          notes: input.notes,
        })
      );

      await writeAudit({
        businessId: ctx.session.businessId,
        userId: ctx.session.userId,
        action: `expense.${input.action}`,
        entityType: "Expense",
        entityId: id,
        afterData: { status: expense.status, notes: input.notes },
      });

      return ok({ id: expense.id, status: expense.status });
    } catch (e) {
      if (e instanceof ExpenseError) return fail(e.message, e.status);
      throw e;
    }
  } catch (e) {
    return handleError(e);
  }
}
