import { prisma } from "@/lib/db";
import { requireLogin } from "@/lib/rbac-server";
import {
  getDashboardKPIs,
  getSalesByDay,
  getSalesByBranch,
  getSalesByRemark,
  lastNDaysRange,
} from "@/lib/reports";
import DashboardClient from "./dashboard-client";

export default async function DashboardPage() {
  const ctx = await requireLogin();

  const range = lastNDaysRange(14);

  const [kpis, salesByDay, salesByBranch, salesByRemark] = await Promise.all([
    getDashboardKPIs(prisma, ctx.session.businessId, ctx.locationIds),
    getSalesByDay(prisma, ctx.session.businessId, ctx.locationIds, range),
    getSalesByBranch(prisma, ctx.session.businessId, ctx.locationIds, range),
    getSalesByRemark(
      prisma,
      ctx.session.businessId,
      ctx.locationIds,
      lastNDaysRange(30)
    ),
  ]);

  return (
    <DashboardClient
      user={{ name: ctx.session.name }}
      kpis={kpis}
      salesByDay={salesByDay}
      salesByBranch={salesByBranch}
      salesByRemark={salesByRemark.rows}
      uniqueSaleCount={salesByRemark.uniqueSaleCount}
    />
  );
}
