import { NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { getAuthContext, requirePermission } from "@/lib/rbac";
import { productUpdateSchema } from "@/lib/validation";
import { ok, fail, handleError } from "@/lib/api";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "products.view");
    const { id } = await params;

    const product = await prisma.product.findFirst({
      where: { id, businessId: ctx.session.businessId },
      include: {
        category: true,
        brand: true,
        variants: { orderBy: { sku: "asc" } },
      },
    });
    if (!product) return fail("Product not found", 404);
    return ok(product);
  } catch (e) {
    return handleError(e);
  }
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "products.manage");
    const { id } = await params;
    const input = productUpdateSchema.parse(await req.json());

    const existing = await prisma.product.findFirst({
      where: { id, businessId: ctx.session.businessId },
    });
    if (!existing) return fail("Product not found", 404);

    const updated = await prisma.product.update({
      where: { id },
      data: {
        name: input.name ?? undefined,
        categoryId: input.categoryId === undefined ? undefined : input.categoryId,
        brandId: input.brandId === undefined ? undefined : input.brandId,
        status: input.status ?? undefined,
      },
    });
    return ok(updated);
  } catch (e) {
    return handleError(e);
  }
}
