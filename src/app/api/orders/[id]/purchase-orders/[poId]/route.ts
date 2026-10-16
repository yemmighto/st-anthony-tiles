import { NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { getAuthContext, requirePermission } from "@/lib/rbac";
import { writeAudit } from "@/lib/audit";
import { unlinkPurchaseOrder, OrderLinkError } from "@/lib/order-purchase-links";
import { ok, fail, handleError } from "@/lib/api";

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string; poId: string }> }
) {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "orders.link_purchase");

    const { id, poId } = await params;

    try {
      await prisma.$transaction(async (tx) =>
        unlinkPurchaseOrder(tx, {
          businessId: ctx.session.businessId,
          orderId: id,
          purchaseOrderId: poId,
        })
      );

      await writeAudit({
        businessId: ctx.session.businessId,
        userId: ctx.session.userId,
        action: "order.unlink_purchase",
        entityType: "Order",
        entityId: id,
        beforeData: { purchaseOrderId: poId },
      });

      return ok({ success: true });
    } catch (e) {
      if (e instanceof OrderLinkError) return fail(e.message, e.status);
      throw e;
    }
  } catch (e) {
    return handleError(e);
  }
}
