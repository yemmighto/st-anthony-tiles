import { NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { getAuthContext, requirePermission } from "@/lib/rbac";
import { getProfitAndLoss, monthRange } from "@/lib/reports";
import { ok, fail, handleError } from "@/lib/api";

export async function GET(req: NextRequest) {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "reports.profit.view");

    const sp = req.nextUrl.searchParams;
    const defaultRange = monthRange();
    const from = sp.get("from") ? new Date(sp.get("from")!) : defaultRange.from;
    const to = sp.get("to") ? new Date(sp.get("to") + "T23:59:59") : defaultRange.to;

    const locationId = sp.get("locationId");
    const locationFilter =
      locationId && ctx.locationIds.includes(locationId)
        ? [locationId]
        : ctx.locationIds;

    const pnl = await getProfitAndLoss(
      prisma,
      ctx.session.businessId,
      locationFilter,
      { from, to }
    );

    return ok(pnl);
  } catch (e) {
    return handleError(e);
  }
}
