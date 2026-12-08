import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getAuthContext, requirePermission } from "@/lib/rbac";
import { variantSchema } from "@/lib/validation";
import { ok, fail, handleError } from "@/lib/api";

const patchSchema = variantSchema.partial().omit({ id: true });

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "products.manage");
    const { id } = await params;

    const existing = await prisma.productVariant.findFirst({
      where: { id, product: { businessId: ctx.session.businessId } },
    });
    if (!existing) return fail("Variant not found", 404);

    const input = patchSchema.parse(await req.json());

    if (input.sku && input.sku !== existing.sku) {
      const clash = await prisma.productVariant.findUnique({ where: { sku: input.sku } });
      if (clash) return fail(`SKU already exists: ${input.sku}`, 409);
    }

    const updated = await prisma.productVariant.update({
      where: { id },
      data: {
        sku: input.sku ?? undefined,
        colour: input.colour === undefined ? undefined : input.colour,
        design: input.design === undefined ? undefined : input.design,
        size: input.size === undefined ? undefined : input.size,
        baseUnit: input.baseUnit ?? undefined,
        piecesPerCarton:
          input.piecesPerCarton === undefined ? undefined : input.piecesPerCarton,
        purchaseCost: input.purchaseCost === undefined ? undefined : input.purchaseCost,
        retailPrice: input.retailPrice === undefined ? undefined : input.retailPrice,
        wholesalePrice: input.wholesalePrice === undefined ? undefined : input.wholesalePrice,
        minPrice: input.minPrice === undefined ? undefined : input.minPrice,
        reorderLevel: input.reorderLevel ?? undefined,
        imageUrl: input.imageUrl === undefined ? undefined : input.imageUrl,
      },
    });
    return ok(updated);
  } catch (e) {
    return handleError(e);
  }
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "products.manage");
    const { id } = await params;

    const existing = await prisma.productVariant.findFirst({
      where: { id, product: { businessId: ctx.session.businessId } },
    });
    if (!existing) return fail("Variant not found", 404);

    // Safety: refuse if it's the last variant
    const count = await prisma.productVariant.count({ where: { productId: existing.productId } });
    if (count <= 1) return fail("A product must have at least one variant", 400);

    await prisma.productVariant.delete({ where: { id } });
    return ok({ success: true });
  } catch (e) {
    return handleError(e);
  }
}
