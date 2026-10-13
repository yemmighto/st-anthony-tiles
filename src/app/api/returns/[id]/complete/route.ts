import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getAuthContext, requirePermission } from "@/lib/rbac";
import { completeReturn, ReturnError } from "@/lib/returns";
import { writeAudit } from "@/lib/audit";
import { ok, fail, handleError } from "@/lib/api";

const schema = z.object({
  idempotencyKey: z.string().uuid(),
});

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "returns.process");
    const { id } = await params;
    const input = schema.parse(await req.json());

    try {
      const result = await prisma.$transaction(
        async (tx) =>
          completeReturn(tx, {
            businessId: ctx.session.businessId,
            returnId: id,
            userId: ctx.session.userId,
            idempotencyKey: input.idempotencyKey,
          }),
        { isolationLevel: "Serializable" }
      );

      await writeAudit({
        businessId: ctx.session.businessId,
        userId: ctx.session.userId,
        action: "return.complete",
        entityType: "Return",
        entityId: id,
        afterData: {
          totalCredit: result.totalCredit,
          appliedToSale: result.appliedToSale,
          creditedToCustomer: result.creditedToCustomer,
        },
      });

      return ok(result);
    } catch (e) {
      if (e instanceof ReturnError) return fail(e.message, e.status);
      throw e;
    }
  } catch (e) {
    return handleError(e);
  }
}
