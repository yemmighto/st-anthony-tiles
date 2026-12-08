import { NextRequest } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { getAuthContext, requirePermission } from "@/lib/rbac";
import { productSchema } from "@/lib/validation";
import { ok, created, fail, handleError } from "@/lib/api";

export async function GET(req: NextRequest) {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "products.view");

    const q = req.nextUrl.searchParams.get("q")?.trim() || "";
    const categoryId = req.nextUrl.searchParams.get("categoryId") || undefined;
    const brandId = req.nextUrl.searchParams.get("brandId") || undefined;
    const status = req.nextUrl.searchParams.get("status") || undefined;

    const where: Prisma.ProductWhereInput = {
      businessId: ctx.session.businessId,
      ...(categoryId ? { categoryId } : {}),
      ...(brandId ? { brandId } : {}),
      ...(status ? { status } : {}),
      ...(q
        ? {
            OR: [
              { name: { contains: q, mode: "insensitive" as const } },
              { variants: { some: { sku: { contains: q, mode: "insensitive" as const } } } },
            ],
          }
        : {}),
    };

    const products = await prisma.product.findMany({
      where,
      include: {
        category: { select: { id: true, name: true } },
        brand: { select: { id: true, name: true } },
        variants: {
          orderBy: { sku: "asc" },
          select: {
            id: true, sku: true, colour: true, size: true, baseUnit: true,
            retailPrice: true, wholesalePrice: true, status: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 200,
    });

    return ok(products);
  } catch (e) {
    return handleError(e);
  }
}

export async function POST(req: NextRequest) {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "products.manage");
    const input = productSchema.parse(await req.json());

    // Check SKU uniqueness within business
    const skus = input.variants.map((v) => v.sku);
    const duplicates = skus.filter((s, i) => skus.indexOf(s) !== i);
    if (duplicates.length) {
      return fail(`Duplicate SKU in payload: ${duplicates.join(", ")}`, 409);
    }

    const existing = await prisma.productVariant.findMany({
      where: { sku: { in: skus } },
      select: { sku: true },
    });
    if (existing.length) {
      return fail(`SKU already exists: ${existing.map((v) => v.sku).join(", ")}`, 409);
    }

    const product = await prisma.$transaction(async (tx) => {
      const p = await tx.product.create({
        data: {
          businessId: ctx.session.businessId,
          name: input.name,
          categoryId: input.categoryId || null,
          brandId: input.brandId || null,
          status: input.status,
        },
      });

      await tx.productVariant.createMany({
        data: input.variants.map((v) => ({
          productId: p.id,
          sku: v.sku,
          colour: v.colour || null,
          design: v.design || null,
          size: v.size || null,
          baseUnit: v.baseUnit,
          piecesPerCarton: v.piecesPerCarton ?? null,
          purchaseCost: v.purchaseCost ?? null,
          retailPrice: v.retailPrice ?? null,
          wholesalePrice: v.wholesalePrice ?? null,
          minPrice: v.minPrice ?? null,
          reorderLevel: v.reorderLevel ?? 0,
          imageUrl: v.imageUrl ?? null,
        })),
      });

      return p;
    });

    return created(product);
  } catch (e) {
    return handleError(e);
  }
}
