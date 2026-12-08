import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requirePagePermission } from "@/lib/rbac-server";
import ProductForm from "../product-form";

export default async function EditProductPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requirePagePermission("products.manage");
  const { id } = await params;

  const [product, categories, brands] = await Promise.all([
    prisma.product.findFirst({
      where: { id, businessId: ctx.session.businessId },
      include: { variants: { orderBy: { sku: "asc" } } },
    }),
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

  if (!product) notFound();

  return (
    <ProductForm
      mode="edit"
      categories={categories}
      brands={brands}
      initial={{
        id: product.id,
        name: product.name,
        categoryId: product.categoryId,
        brandId: product.brandId,
        status: product.status as "active" | "discontinued",
        variants: product.variants.map((v) => ({
          id: v.id,
          sku: v.sku,
          colour: v.colour,
          design: v.design,
          size: v.size,
          baseUnit: v.baseUnit,
          piecesPerCarton: v.piecesPerCarton ?? null,
          purchaseCost: v.purchaseCost ? Number(v.purchaseCost) : null,
          retailPrice: v.retailPrice ? Number(v.retailPrice) : null,
          wholesalePrice: v.wholesalePrice ? Number(v.wholesalePrice) : null,
          minPrice: v.minPrice ? Number(v.minPrice) : null,
          reorderLevel: v.reorderLevel ?? 0,
          imageUrl: v.imageUrl,
        })),
      }}
    />
  );
}
