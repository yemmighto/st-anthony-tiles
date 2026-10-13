import { prisma } from "@/lib/db";
import { requirePagePermission } from "@/lib/rbac-server";
import ProductForm from "../product-form";

export default async function NewProductPage() {
  const ctx = await requirePagePermission("products.manage");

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

  return <ProductForm categories={categories} brands={brands} mode="create" />;
}
