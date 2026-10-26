import { NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { getAuthContext, requirePermission } from "@/lib/rbac";
import { ok, handleError } from "@/lib/api";
import { getSalesByRemark } from "@/lib/reports";

export async function GET(req: NextRequest) {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "reports.view");

    const sp = req.nextUrl.searchParams;
    const fromStr = sp.get("from");
    const toStr = sp.get("to");

    const to = toStr ? new Date(toStr + "T23:59:59") : new Date();
    const from = fromStr
      ? new Date(fromStr + "T00:00:00")
      : new Date(to.getTime() - 30 * 24 * 60 * 60 * 1000);

    const result = await getSalesByRemark(
      prisma,
      ctx.session.businessId,
      ctx.locationIds,
      { from, to }
    );

    return ok(result);
  } catch (e) {
    return handleError(e);
  }
}
