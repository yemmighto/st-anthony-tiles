import { NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { getAuthContext, requirePermission } from "@/lib/rbac";
import { getCashPositionReport } from "@/lib/reports";
import { ok, handleError } from "@/lib/api";

export async function GET(req: NextRequest) {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "orders.view");

    const sp = req.nextUrl.searchParams;
    const from = sp.get("from") ? new Date(sp.get("from")!) : undefined;
    const to = sp.get("to") ? new Date(sp.get("to") + "T23:59:59") : undefined;

    const report = await getCashPositionReport(prisma, ctx.session.businessId, {
      from,
      to,
      customerId: sp.get("customerId") || undefined,
    });

    return ok(report);
  } catch (e) {
    return handleError(e);
  }
}
