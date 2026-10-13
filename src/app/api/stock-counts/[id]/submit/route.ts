import { NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { getAuthContext, requirePermission } from "@/lib/rbac";
import { submitStockCount, StockCountError } from "@/lib/stock-counts";
import { writeAudit } from "@/lib/audit";
import { ok, fail, handleError } from "@/lib/api";

export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "stock.count");
    const { id } = await params;

    const count = await prisma.stockCount.findFirst({
      where: { id, businessId: ctx.session.businessId },
      select: { locationId: true },
    });
    if (!count) return fail("Stock count not found", 404);
    if (!ctx.locationIds.includes(count.locationId)) {
      return fail("No access to this branch", 403);
    }

    try {
      const result = await prisma.$transaction(async (tx) =>
        submitStockCount(tx, {
          businessId: ctx.session.businessId,
          countId: id,
          userId: ctx.session.userId,
        })
      );

      await writeAudit({
        businessId: ctx.session.businessId,
        userId: ctx.session.userId,
        action: "stock_count.submit",
        entityType: "StockCount",
        entityId: id,
        afterData: { reference: result.reference },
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
