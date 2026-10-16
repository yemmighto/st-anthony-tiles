import { NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { getAuthContext, requirePermission } from "@/lib/rbac";
import { writeAudit } from "@/lib/audit";
import { applyCustomerCredit, OrderPaymentError } from "@/lib/order-payments";
import { ok, fail, handleError } from "@/lib/api";

export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "payment.receive");

    const { id } = await params;

    try {
      const result = await prisma.$transaction(
        async (tx) =>
          applyCustomerCredit(tx, {
            businessId: ctx.session.businessId,
            customerId: id,
            userId: ctx.session.userId,
          }),
        { isolationLevel: "Serializable" }
      );

      await writeAudit({
        businessId: ctx.session.businessId,
        userId: ctx.session.userId,
        action: "customer.apply_credit",
        entityType: "Customer",
        entityId: id,
        afterData: {
          totalApplied: result.totalApplied,
          remainingCredit: result.remainingCredit,
          allocationsCount: result.appliedTo.length,
        },
      });

      return ok(result);
    } catch (e) {
      if (e instanceof OrderPaymentError) return fail(e.message, e.status);
      throw e;
    }
  } catch (e) {
    return handleError(e);
  }
}
