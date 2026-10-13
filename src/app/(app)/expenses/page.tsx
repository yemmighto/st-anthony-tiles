import { prisma } from "@/lib/db";
import { requirePagePermission } from "@/lib/rbac-server";
import ExpensesClient from "./expenses-client";

export default async function ExpensesPage() {
  const ctx = await requirePagePermission("expenses.view");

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

  return (
    <ExpensesClient
      categories={categories}
      locations={locations}
      canCreate={ctx.permissions.has("expenses.create")}
      canApprove={ctx.permissions.has("expenses.approve")}
    />
  );
}
