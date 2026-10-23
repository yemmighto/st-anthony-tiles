import { prisma } from "@/lib/db";
import { requirePagePermission } from "@/lib/rbac-server";
import ShowroomClient from "./showroom-client";

export default async function ShowroomPage() {
  const ctx = await requirePagePermission("products.view");
  const businessId = ctx.session.businessId;

  const [products, categories, brands, business] = await Promise.all([
    prisma.product.findMany({
      where: { businessId, status: "active" },
      include: {
        category: { select: { id: true, name: true } },
        brand: { select: { id: true, name: true } },
        variants: {
          where: { status: "active" },
          select: {
            id: true,
            sku: true,
            colour: true,
            design: true,
            size: true,
            retailPrice: true,
            imageUrl: true,
          },
          orderBy: { createdAt: "asc" },
        },
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.productCategory.findMany({
      where: { businessId },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
    prisma.brand.findMany({
      where: { businessId },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
    prisma.business.findUnique({
      where: { id: businessId },
      select: { name: true, showroomToken: true },
    }),
  ]);

  return (
    <ShowroomClient
      businessName={business?.name ?? ""}
      showroomToken={business?.showroomToken ?? null}
      canManage={ctx.permissions.has("products.manage")}
      products={products.map((p) => ({
        id: p.id,
        name: p.name,
        categoryName: p.category?.name ?? null,
        brandName: p.brand?.name ?? null,
        variants: p.variants.map((v) => ({
          id: v.id,
          sku: v.sku,
          colour: v.colour,
          design: v.design,
          size: v.size,
          retailPrice: v.retailPrice ? Number(v.retailPrice) : null,
          imageUrl: v.imageUrl,
        })),
      }))}
      categories={categories}
      brands={brands}
    />
  );
}
