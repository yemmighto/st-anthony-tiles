import { NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { getAuthContext, requirePermission } from "@/lib/rbac";
import { brandSchema } from "@/lib/validation";
import { ok, fail, handleError } from "@/lib/api";

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "products.manage");
    const { id } = await params;
    const input = brandSchema.parse(await req.json());

    const existing = await prisma.brand.findFirst({
      where: { id, businessId: ctx.session.businessId },
    });
    if (!existing) return fail("Brand not found", 404);

    const updated = await prisma.brand.update({
      where: { id },
      data: { name: input.name },
    });
    return ok(updated);
  } catch (e) {
    return handleError(e);
  }
}
