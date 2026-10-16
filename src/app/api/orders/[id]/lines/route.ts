import { NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { getAuthContext, requirePermission } from "@/lib/rbac";
import { addOrderLine, OrderError } from "@/lib/orders";
import { addOrderLineSchema } from "@/lib/validation";
import { created, fail, handleError } from "@/lib/api";

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "orders.edit");

    const { id } = await params;
    const input = addOrderLineSchema.parse(await req.json());

    try {
      const result = await prisma.$transaction(async (tx) =>
        addOrderLine(tx, {
          businessId: ctx.session.businessId,
          orderId: id,
          productVariantId: input.productVariantId,
          quantity: input.quantity,
          sellingUnitPrice: input.sellingUnitPrice,
          notes: input.notes ?? null,
        })
      );
      return created(result);
    } catch (e) {
      if (e instanceof OrderError) return fail(e.message, e.status);
      throw e;
    }
  } catch (e) {
    return handleError(e);
  }
}
