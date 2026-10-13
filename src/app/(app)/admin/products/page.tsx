import { prisma } from "@/lib/db";
import { requirePagePermission } from "@/lib/rbac-server";
import ProductsClient from "./products-client";

export default async function ProductsPage() {
  const ctx = await requirePagePermission("products.view");

  const [categories, brands] = await Promise.all([
    prisma.productCategory.findMany({
      where: { businessId: ctx.session.businessId },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
    prisma.brand.findMany({
      where: { businessId: ctx.session.businessId },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
  ]);

  const canManage = ctx.permissions.has("products.manage");

  return <ProductsClient categories={categories} brands={brands} canManage={canManage} />;
}
