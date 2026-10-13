import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getAuthContext, requirePermission } from "@/lib/rbac";
import { approveStockCount, StockCountError } from "@/lib/stock-counts";
import { writeAudit } from "@/lib/audit";
import { ok, fail, handleError } from "@/lib/api";

const schema = z.object({
  reason: z.string().optional(),
});

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "inventory.adjust");
    const { id } = await params;
    const input = schema.parse(await req.json());

    const count = await prisma.stockCount.findFirst({
      where: { id, businessId: ctx.session.businessId },
      select: { locationId: true, reference: true },
    });
    if (!count) return fail("Stock count not found", 404);
    if (!ctx.locationIds.includes(count.locationId)) {
      return fail("No access to this branch", 403);
    }

    try {
      const result = await prisma.$transaction(
        async (tx) =>
          approveStockCount(tx, {
            businessId: ctx.session.businessId,
            countId: id,
            userId: ctx.session.userId,
            reason: input.reason,
          }),
        { isolationLevel: "Serializable" }
      );

      await writeAudit({
        businessId: ctx.session.businessId,
        userId: ctx.session.userId,
        action: "stock_count.approve",
        entityType: "StockCount",
        entityId: id,
        afterData: { reference: result.reference, reason: input.reason },
      });

      return ok({ id: result.id, status: result.status });
    } catch (e) {
      if (e instanceof StockCountError) return fail(e.message, e.status);
      throw e;
    }
  } catch (e) {
    return handleError(e);
  }
}
