import { NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { getAuthContext, requirePermission } from "@/lib/rbac";
import { writeAudit } from "@/lib/audit";
import { closeOrder, OrderError } from "@/lib/orders";
import { ok, fail, handleError } from "@/lib/api";

export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "orders.close");

    const { id } = await params;

    try {
      const result = await prisma.$transaction(async (tx) =>
        closeOrder(tx, { businessId: ctx.session.businessId, orderId: id })
      );

      await writeAudit({
        businessId: ctx.session.businessId,
        userId: ctx.session.userId,
        action: "order.close",
        entityType: "Order",
        entityId: id,
      });

      return ok({ success: true, status: "closed" });
    } catch (e) {
      if (e instanceof OrderError) return fail(e.message, e.status);
      throw e;
    }
  } catch (e) {
    return handleError(e);
  }
}
