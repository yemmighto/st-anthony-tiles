import { prisma } from "@/lib/db";
import { requirePagePermission } from "@/lib/rbac-server";
import CategoriesClient from "./categories-client";

export default async function CategoriesPage() {
  const ctx = await requirePagePermission("products.view");

  const rows = await prisma.productCategory.findMany({
    where: { businessId: ctx.session.businessId },
    include: { _count: { select: { products: true } } },
    orderBy: { name: "asc" },
  });

  return (
    <CategoriesClient
      canManage={ctx.permissions.has("products.manage")}
      categories={rows.map((r) => ({
        id: r.id, name: r.name, productCount: r._count.products,
      }))}
    />
  );
}
