import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getAuthContext, requirePermission } from "@/lib/rbac";
import { ok, created, fail, handleError } from "@/lib/api";

export async function GET() {
  try {
    const ctx = await getAuthContext();
    if (!ctx) return fail("Unauthorized", 401);
    if (
      !ctx.permissions.has("expenses.view") &&
      !ctx.permissions.has("expenses.create")
    ) {
      return fail("Forbidden", 403);
    }

    const rows = await prisma.expenseCategory.findMany({
      where: { businessId: ctx.session.businessId },
      include: { _count: { select: { expenses: true } } },
      orderBy: { name: "asc" },
    });
    return ok(
      rows.map((r) => ({
        id: r.id,
        name: r.name,
        isSystem: r.isSystem,
        expenseCount: r._count.expenses,
      }))
    );
  } catch (e) {
    return handleError(e);
  }
}

const createSchema = z.object({ name: z.string().min(2) });

export async function POST(req: NextRequest) {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "expenses.approve");
    const input = createSchema.parse(await req.json());

    const existing = await prisma.expenseCategory.findFirst({
      where: { businessId: ctx.session.businessId, name: input.name },
    });
    if (existing) return fail("Category already exists", 409);

    const cat = await prisma.expenseCategory.create({
      data: { businessId: ctx.session.businessId, name: input.name },
    });
    return created(cat);
  } catch (e) {
    return handleError(e);
  }
}
