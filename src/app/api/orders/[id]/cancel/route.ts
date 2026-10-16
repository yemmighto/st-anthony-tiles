import { NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { getAuthContext, requirePermission } from "@/lib/rbac";
import { writeAudit } from "@/lib/audit";
import { cancelOrder, OrderError } from "@/lib/orders";
import { cancelOrderSchema } from "@/lib/validation";
import { ok, fail, handleError } from "@/lib/api";

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "orders.close");

    const { id } = await params;
    const body = await req.json();
    const { reason } = cancelOrderSchema.parse(body);

    try {
      await prisma.$transaction(async (tx) =>
        cancelOrder(tx, {
          businessId: ctx.session.businessId,
          orderId: id,
          reason,
        })
      );

      await writeAudit({
        businessId: ctx.session.businessId,
        userId: ctx.session.userId,
        action: "order.cancel",
        entityType: "Order",
        entityId: id,
        reason,
      });

      return ok({ success: true, status: "cancelled" });
    } catch (e) {
      if (e instanceof OrderError) return fail(e.message, e.status);
      throw e;
    }
  } catch (e) {
    return handleError(e);
  }
}
