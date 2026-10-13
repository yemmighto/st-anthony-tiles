import { prisma } from "@/lib/db";
import { requirePagePermission } from "@/lib/rbac-server";
import NewExpenseClient from "./new-client";

export default async function NewExpensePage() {
  const ctx = await requirePagePermission("expenses.create");

  const [categories, locations] = await Promise.all([
    prisma.expenseCategory.findMany({
      where: { businessId: ctx.session.businessId },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
    prisma.location.findMany({
      where: { businessId: ctx.session.businessId, id: { in: ctx.locationIds } },
      orderBy: { name: "asc" },
      select: { id: true, name: true, code: true },
    }),
  ]);

  return <NewExpenseClient categories={categories} locations={locations} />;
}
