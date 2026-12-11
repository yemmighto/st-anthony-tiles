import { prisma } from "@/lib/db";
import { requireLogin } from "@/lib/rbac-server";
import {
  getDashboardKPIs,
  getRangeKPIs,
  getSalesByDay,
  getSalesByBranch,
  getSalesByRemark,
  getWholesaleKPIs,
  getWholesaleCustomers,
  lastNDaysRange,
  monthRange,
} from "@/lib/reports";
import DashboardClient from "./dashboard-client";

type SearchParams = Promise<{ from?: string; to?: string }>;

function isoDay(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function formatLabel(fromStr: string, toStr: string): string {
  const from = new Date(fromStr + "T00:00:00");
  const to = new Date(toStr + "T00:00:00");
  const sameDay = fromStr === toStr;
  const fmt = (d: Date) =>
    d.toLocaleDateString("en-NG", { dateStyle: "medium" });
  return sameDay ? fmt(from) : `${fmt(from)} – ${fmt(to)}`;
}

function parseRange(sp: { from?: string; to?: string }) {
  // Default = MTD
  if (!sp.from && !sp.to) {
    const m = monthRange();
    return {
      range: m,
      fromStr: isoDay(m.from),
      toStr: isoDay(m.to),
      label: formatLabel(isoDay(m.from), isoDay(m.to)),
    };
  }
  const to = sp.to ? new Date(sp.to + "T23:59:59.999") : new Date();
  const from = sp.from ? new Date(sp.from + "T00:00:00.000") : monthRange().from;
  const fromStr = sp.from ?? isoDay(from);
  const toStr = sp.to ?? isoDay(to);
  return {
    range: { from, to },
    fromStr,
    toStr,
    label: formatLabel(fromStr, toStr),
  };
}

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const ctx = await requireLogin();
  const sp = await searchParams;
  const rangeInfo = parseRange(sp);

  const chartRange = lastNDaysRange(14);
  const remarkRange = lastNDaysRange(30);

  const [
    kpis,
    rangeKPIs,
    wholesaleKPIs,
    wholesaleCustomers,
    salesByDay,
    salesByBranch,
    salesByRemark,
  ] = await Promise.all([
    getDashboardKPIs(prisma, ctx.session.businessId, ctx.locationIds),
    getRangeKPIs(
      prisma,
      ctx.session.businessId,
      ctx.locationIds,
      rangeInfo.range
    ),
    getWholesaleKPIs(prisma, ctx.session.businessId, rangeInfo.range),
    getWholesaleCustomers(
      prisma,
      ctx.session.businessId,
      rangeInfo.range,
      20
    ),
    getSalesByDay(prisma, ctx.session.businessId, ctx.locationIds, chartRange),
    getSalesByBranch(
      prisma,
      ctx.session.businessId,
      ctx.locationIds,
      chartRange
    ),
    getSalesByRemark(
      prisma,
      ctx.session.businessId,
      ctx.locationIds,
      remarkRange
    ),
  ]);

  return (
    <DashboardClient
      user={{ name: ctx.session.name }}
      kpis={kpis}
      rangeKPIs={rangeKPIs}
      rangeInfo={{
        fromStr: rangeInfo.fromStr,
        toStr: rangeInfo.toStr,
        label: rangeInfo.label,
      }}
      wholesaleKPIs={wholesaleKPIs}
      wholesaleCustomers={wholesaleCustomers}
      salesByDay={salesByDay}
      salesByBranch={salesByBranch}
      salesByRemark={salesByRemark.rows}
      uniqueSaleCount={salesByRemark.uniqueSaleCount}
    />
  );
}
