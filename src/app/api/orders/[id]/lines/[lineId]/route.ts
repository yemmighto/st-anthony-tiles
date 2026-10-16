import { NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { getAuthContext, requirePermission } from "@/lib/rbac";
import { updateOrderLine, removeOrderLine, OrderError } from "@/lib/orders";
import { updateOrderLineSchema } from "@/lib/validation";
import { ok, fail, handleError } from "@/lib/api";

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string; lineId: string }> }
) {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "orders.edit");

    const { id, lineId } = await params;
    const input = updateOrderLineSchema.parse(await req.json());

    try {
      await prisma.$transaction(async (tx) =>
        updateOrderLine(tx, {
          businessId: ctx.session.businessId,
          orderId: id,
          lineId,
          quantity: input.quantity,
          sellingUnitPrice: input.sellingUnitPrice,
          notes: input.notes === undefined ? undefined : input.notes,
        })
      );
      return ok({ success: true });
    } catch (e) {
      if (e instanceof OrderError) return fail(e.message, e.status);
      throw e;
    }
  } catch (e) {
    return handleError(e);
  }
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string; lineId: string }> }
) {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "orders.edit");

    const { id, lineId } = await params;

    try {
      await prisma.$transaction(async (tx) =>
        removeOrderLine(tx, {
          businessId: ctx.session.businessId,
          orderId: id,
          lineId,
        })
      );
      return ok({ success: true });
    } catch (e) {
      if (e instanceof OrderError) return fail(e.message, e.status);
      throw e;
    }
  } catch (e) {
    return handleError(e);
  }
}
