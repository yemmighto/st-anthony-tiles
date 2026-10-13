import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getAuthContext, requirePermission } from "@/lib/rbac";
import { updateCountLine, StockCountError } from "@/lib/stock-counts";
import { ok, fail, handleError } from "@/lib/api";

const schema = z.object({
  countedQty: z.coerce.number().nonnegative(),
  notes: z.string().optional(),
});

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string; lineId: string }> }
) {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "stock.count");
    const { id, lineId } = await params;
    const input = schema.parse(await req.json());

    const count = await prisma.stockCount.findFirst({
      where: { id, businessId: ctx.session.businessId },
      select: { locationId: true },
    });
    if (!count) return fail("Stock count not found", 404);
    if (!ctx.locationIds.includes(count.locationId)) {
      return fail("No access to this branch", 403);
    }

    try {
      const line = await prisma.$transaction(async (tx) =>
        updateCountLine(tx, {
          businessId: ctx.session.businessId,
          countId: id,
          lineId,
          countedQty: input.countedQty,
          notes: input.notes,
        })
      );

      return ok({
        id: line.id,
        countedQty: Number(line.countedQty),
        systemQty: Number(line.systemQty),
        differenceQty: Number(line.differenceQty),
      });
    } catch (e) {
      if (e instanceof StockCountError) return fail(e.message, e.status);
      throw e;
    }
  } catch (e) {
    return handleError(e);
  }
}
