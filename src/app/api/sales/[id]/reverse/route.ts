import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getAuthContext, requirePermission } from "@/lib/rbac";
import { reverseSale, ReversalError } from "@/lib/sales-reversals";
import { writeAudit } from "@/lib/audit";
import { ok, fail, handleError } from "@/lib/api";

const schema = z.object({
  idempotencyKey: z.string().uuid(),
  reason: z.string().min(3, "Reason must be at least 3 characters"),
});

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "sales.reverse");
    const { id } = await params;
    const input = schema.parse(await req.json());

    // Branch access check
    const sale = await prisma.sale.findFirst({
      where: { id, businessId: ctx.session.businessId },
      select: { locationId: true, invoiceNumber: true },
    });
    if (!sale) return fail("Sale not found", 404);
    if (!ctx.locationIds.includes(sale.locationId)) {
      return fail("You don't have access to this sale's branch", 403);
    }

    try {
      const result = await prisma.$transaction(
        async (tx) =>
          reverseSale(tx, {
            businessId: ctx.session.businessId,
            saleId: id,
            userId: ctx.session.userId,
            reason: input.reason,
            idempotencyKey: input.idempotencyKey,
          }),
        { isolationLevel: "Serializable" }
      );

      await writeAudit({
        businessId: ctx.session.businessId,
        userId: ctx.session.userId,
        action: "sale.reverse",
        entityType: "Sale",
        entityId: id,
        afterData: {
          reversalNumber: result.reversalNumber,
          invoiceNumber: sale.invoiceNumber,
          totalReversed: result.totalReversed,
          paidReversed: result.paidReversed,
          creditIssued: result.creditIssued,
        },
        reason: input.reason,
      });

      return ok(result);
    } catch (e) {
      if (e instanceof ReversalError) return fail(e.message, e.status);
      throw e;
    }
  } catch (e) {
    return handleError(e);
  }
}
