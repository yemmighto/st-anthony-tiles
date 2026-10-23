import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import PublicGridClient from "./grid-client";

export default async function PublicShowroomPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;

  const business = await prisma.business.findUnique({
    where: { showroomToken: token },
    select: { id: true, name: true },
  });

  if (!business) notFound();

  const [products, categories, brands] = await Promise.all([
    prisma.product.findMany({
      where: { businessId: business.id, status: "active" },
      include: {
        category: { select: { name: true } },
        brand: { select: { name: true } },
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
      where: { businessId: business.id },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
    prisma.brand.findMany({
      where: { businessId: business.id },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
  ]);

  return (
    <PublicGridClient
      businessName={business.name}
      token={token}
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
