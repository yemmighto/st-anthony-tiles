import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import PublicDetailClient from "./detail-client";

export default async function PublicProductPage({
  params,
}: {
  params: Promise<{ token: string; id: string }>;
}) {
  const { token, id } = await params;

  const business = await prisma.business.findUnique({
    where: { showroomToken: token },
    select: { id: true, name: true },
  });

  if (!business) notFound();

  const product = await prisma.product.findFirst({
    where: { id, businessId: business.id, status: "active" },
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
          baseUnit: true,
          retailPrice: true,
          imageUrl: true,
        },
        orderBy: { createdAt: "asc" },
      },
    },
  });

  if (!product) notFound();

  return (
    <PublicDetailClient
      businessName={business.name}
      token={token}
      product={{
        id: product.id,
        name: product.name,
        categoryName: product.category?.name ?? null,
        brandName: product.brand?.name ?? null,
        variants: product.variants.map((v) => ({
          id: v.id,
          sku: v.sku,
          colour: v.colour,
          design: v.design,
          size: v.size,
          baseUnit: v.baseUnit,
          retailPrice: v.retailPrice ? Number(v.retailPrice) : null,
          imageUrl: v.imageUrl,
        })),
      }}
    />
  );
}
