import { NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { getAuthContext, requirePermission } from "@/lib/rbac";
import { writeAudit } from "@/lib/audit";
import { confirmOrder, OrderError } from "@/lib/orders";
import { ok, fail, handleError } from "@/lib/api";

export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "orders.create");

    const { id } = await params;

    try {
      await prisma.$transaction(async (tx) =>
        confirmOrder(tx, { businessId: ctx.session.businessId, orderId: id })
      );

      await writeAudit({
        businessId: ctx.session.businessId,
        userId: ctx.session.userId,
        action: "order.confirm",
        entityType: "Order",
        entityId: id,
      });

      return ok({ success: true, status: "confirmed" });
    } catch (e) {
      if (e instanceof OrderError) return fail(e.message, e.status);
      throw e;
    }
  } catch (e) {
    return handleError(e);
  }
}
