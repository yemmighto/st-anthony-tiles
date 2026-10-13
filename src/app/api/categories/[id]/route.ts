import { NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { getAuthContext, requirePermission } from "@/lib/rbac";
import { categorySchema } from "@/lib/validation";
import { ok, fail, handleError } from "@/lib/api";

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "products.manage");
    const { id } = await params;
    const input = categorySchema.parse(await req.json());

    const existing = await prisma.productCategory.findFirst({
      where: { id, businessId: ctx.session.businessId },
    });
    if (!existing) return fail("Category not found", 404);

    const updated = await prisma.productCategory.update({
      where: { id },
      data: { name: input.name },
    });
    return ok(updated);
  } catch (e) {
    return handleError(e);
  }
}
