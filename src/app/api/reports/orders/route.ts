import { NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { getAuthContext, requirePermission } from "@/lib/rbac";
import { getOrderProfitReport, monthRange } from "@/lib/reports";
import { ok, handleError } from "@/lib/api";

export async function GET(req: NextRequest) {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "orders.view");

    const sp = req.nextUrl.searchParams;
    const defaultRange = monthRange();
    const from = sp.get("from") ? new Date(sp.get("from")!) : defaultRange.from;
    const to = sp.get("to") ? new Date(sp.get("to") + "T23:59:59") : defaultRange.to;

    const rows = await getOrderProfitReport(prisma, ctx.session.businessId, {
      from,
      to,
      customerId: sp.get("customerId") || undefined,
      state: sp.get("state") || undefined,
      status: sp.get("status") || undefined,
      onlyUnprofitable: sp.get("onlyUnprofitable") === "true",
    });

    return ok(rows);
  } catch (e) {
    return handleError(e);
  }
}
