import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getAuthContext, requirePermission } from "@/lib/rbac";
import { writeAudit } from "@/lib/audit";
import { deleteCustomerOpeningBalance, OpeningBalanceError } from "@/lib/opening-balances";
import { ok, fail, handleError } from "@/lib/api";

const deleteSchema = z.object({
  reason: z.string().min(3, "Reason is required (min 3 characters)"),
});

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "customer.opening_balance.manage");
    const { id } = await params;

    const body = await req.json();
    const { reason } = deleteSchema.parse(body);

    try {
      const result = await prisma.$transaction(async (tx) =>
        deleteCustomerOpeningBalance(tx, {
          businessId: ctx.session.businessId,
          id,
          reason,
          userId: ctx.session.userId,
        })
      );

      await writeAudit({
        businessId: ctx.session.businessId,
        userId: ctx.session.userId,
        action: "customer.opening_balance.deleted",
        entityType: "CustomerOpeningBalance",
        entityId: result.id,
        beforeData: { amount: result.amount },
        reason,
      });

      return ok({ success: true });
    } catch (e) {
      if (e instanceof OpeningBalanceError) return fail(e.message, e.status);
      throw e;
    }
  } catch (e) {
    return handleError(e);
  }
}
