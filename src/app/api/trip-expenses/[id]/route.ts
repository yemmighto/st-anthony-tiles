import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getAuthContext, requirePermission } from "@/lib/rbac";
import { ok, fail, handleError } from "@/lib/api";
import { writeAudit } from "@/lib/audit";
import { dec } from "@/lib/money";

const patchSchema = z.object({
  type: z.enum(["tyre", "service", "repair", "other"]).optional(),
  description: z.string().min(1).max(200).optional(),
  amount: z.coerce.number().positive().optional(),
  expenseDate: z.string().optional(),
  notes: z.string().max(500).optional().nullable(),
});

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "services.view");
    const { id } = await params;

    const expense = await prisma.tripExpense.findFirst({
      where: { id, businessId: ctx.session.businessId },
      include: {
        truck: { select: { id: true, serialCode: true, plateNumber: true } },
        trip: { select: { id: true, tripNumber: true } },
      },
    });
    if (!expense) return fail("Expense not found", 404);

    return ok(expense);
  } catch (e) {
    return handleError(e);
  }
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "services.expenses.record");
    const { id } = await params;
    const input = patchSchema.parse(await req.json());

    const existing = await prisma.tripExpense.findFirst({
      where: { id, businessId: ctx.session.businessId },
    });
    if (!existing) return fail("Expense not found", 404);

    const updated = await prisma.tripExpense.update({
      where: { id },
      data: {
        type: input.type ?? undefined,
        description: input.description ?? undefined,
        amount: input.amount !== undefined ? dec(input.amount) : undefined,
        expenseDate: input.expenseDate ? new Date(input.expenseDate) : undefined,
        notes: input.notes === undefined ? undefined : input.notes,
      },
    });

    await writeAudit({
      businessId: ctx.session.businessId,
      userId: ctx.session.userId,
      action: "trip_expense.update",
      entityType: "TripExpense",
      entityId: id,
      afterData: input,
    });

    return ok(updated);
  } catch (e) {
    return handleError(e);
  }
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "services.expenses.record");
    const { id } = await params;

    const existing = await prisma.tripExpense.findFirst({
      where: { id, businessId: ctx.session.businessId },
    });
    if (!existing) return fail("Expense not found", 404);

    await prisma.tripExpense.delete({ where: { id } });

    await writeAudit({
      businessId: ctx.session.businessId,
      userId: ctx.session.userId,
      action: "trip_expense.delete",
      entityType: "TripExpense",
      entityId: id,
      beforeData: {
        type: existing.type,
        description: existing.description,
        amount: Number(existing.amount),
      },
    });

    return ok({ success: true });
  } catch (e) {
    return handleError(e);
  }
}
