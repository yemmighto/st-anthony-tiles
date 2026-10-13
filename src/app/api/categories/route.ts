import { NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { getAuthContext, requirePermission } from "@/lib/rbac";
import { categorySchema } from "@/lib/validation";
import { ok, created, fail, handleError } from "@/lib/api";

export async function GET() {
  try {
    const ctx = await getAuthContext();
    if (!ctx) return fail("Unauthorized", 401);
    if (
      !ctx.permissions.has("products.view") &&
      !ctx.permissions.has("products.manage")
    ) return fail("Forbidden", 403);

    const categories = await prisma.productCategory.findMany({
      where: { businessId: ctx.session.businessId },
      include: { _count: { select: { products: true } } },
      orderBy: { name: "asc" },
    });
    return ok(categories);
  } catch (e) {
    return handleError(e);
  }
}

export async function POST(req: NextRequest) {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "products.manage");
    const input = categorySchema.parse(await req.json());

    const existing = await prisma.productCategory.findFirst({
      where: { businessId: ctx.session.businessId, name: input.name },
    });
    if (existing) return fail("Category already exists", 409);

    const category = await prisma.productCategory.create({
      data: { businessId: ctx.session.businessId, name: input.name },
    });
    return created(category);
  } catch (e) {
    return handleError(e);
  }
}
