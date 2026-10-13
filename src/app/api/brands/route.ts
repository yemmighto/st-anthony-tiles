import { NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { getAuthContext, requirePermission } from "@/lib/rbac";
import { brandSchema } from "@/lib/validation";
import { ok, created, fail, handleError } from "@/lib/api";

export async function GET() {
  try {
    const ctx = await getAuthContext();
    if (!ctx) return fail("Unauthorized", 401);
    if (
      !ctx.permissions.has("products.view") &&
      !ctx.permissions.has("products.manage")
    ) return fail("Forbidden", 403);

    const brands = await prisma.brand.findMany({
      where: { businessId: ctx.session.businessId },
      include: { _count: { select: { products: true } } },
      orderBy: { name: "asc" },
    });
    return ok(brands);
  } catch (e) {
    return handleError(e);
  }
}

export async function POST(req: NextRequest) {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "products.manage");
    const input = brandSchema.parse(await req.json());

    const existing = await prisma.brand.findFirst({
      where: { businessId: ctx.session.businessId, name: input.name },
    });
    if (existing) return fail("Brand already exists", 409);

    const brand = await prisma.brand.create({
      data: { businessId: ctx.session.businessId, name: input.name },
    });
    return created(brand);
  } catch (e) {
    return handleError(e);
  }
}
