import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import PublicDetailClient from "./detail-client";

export default async function PublicProductPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string; id: string }>;
  searchParams: Promise<{ branch?: string }>;
}) {
  const { token, id } = await params;
  const { branch } = await searchParams;

  const business = await prisma.business.findUnique({
    where: { showroomToken: token },
    select: { id: true, name: true },
  });
  if (!business) notFound();

  // Validate branch
  let branchId: string | null = null;
  let branchName: string | null = null;
  if (branch) {
    const loc = await prisma.location.findFirst({
      where: { id: branch, businessId: business.id, status: "active" },
      select: { id: true, name: true, code: true },
    });
    if (!loc) notFound();
    branchId = loc.id;
    branchName = `${loc.name} (${loc.code})`;
  }

  const product = await prisma.product.findFirst({
    where: { id, businessId: business.id, status: "active" },
    include: {
      category: { select: { name: true } },
      brand: { select: { name: true } },
      variants: {
        where: {
          status: "active",
          ...(branchId
            ? {
                inventoryBalances: {
                  some: {
                    locationId: branchId,
                    onHandQty: { gt: 0 },
                  },
                },
              }
            : {}),
        },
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
  // If a branch is selected and none of the product's variants are in stock
  // there, treat as not-found — the product isn't really available in that
  // view.
  if (branchId && product.variants.length === 0) notFound();

  return (
    <PublicDetailClient
      businessName={business.name}
      token={token}
      branchId={branchId}
      branchName={branchName}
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
