import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requirePagePermission } from "@/lib/rbac-server";
import DetailClient from "./detail-client";

export default async function ShowroomProductPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const ctx = await requirePagePermission("products.view");
  const { id } = await params;

  const product = await prisma.product.findFirst({
    where: { id, businessId: ctx.session.businessId },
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
          wholesalePrice: true,
          imageUrl: true,
        },
        orderBy: { createdAt: "asc" },
      },
    },
  });

  if (!product) notFound();

  const business = await prisma.business.findUnique({
    where: { id: ctx.session.businessId },
    select: { name: true },
  });

  return (
    <DetailClient
      businessName={business?.name ?? ""}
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
          wholesalePrice: v.wholesalePrice ? Number(v.wholesalePrice) : null,
          imageUrl: v.imageUrl,
        })),
      }}
    />
  );
}
