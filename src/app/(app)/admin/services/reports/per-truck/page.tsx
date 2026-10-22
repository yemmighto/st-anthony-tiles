import { prisma } from "@/lib/db";
import { requirePagePermission } from "@/lib/rbac-server";
import PerTruckClient from "./per-truck-client";

type SearchParams = Promise<{ month?: string }>;

function monthRange(month?: string): { start: Date; end: Date } | null {
  if (!month) return null;
  const [y, m] = month.split("-").map(Number);
  const start = new Date(Date.UTC(y, m - 1, 1, 0, 0, 0));
  const end = new Date(Date.UTC(y, m, 0, 23, 59, 59, 999));
  return { start, end };
}

export default async function PerTruckReportPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const ctx = await requirePagePermission("services.reports.view");
  const { month } = await searchParams;
  const range = monthRange(month);

  const trips = await prisma.trip.findMany({
    where: {
      businessId: ctx.session.businessId,
      ...(range ? { tripDate: { gte: range.start, lte: range.end } } : {}),
    },
    select: {
      truckId: true,
      customerCharge: true,
      totalTripCost: true,
      grossProfit: true,
    },
  });

  const expenses = await prisma.tripExpense.findMany({
    where: {
      businessId: ctx.session.businessId,
      ...(range ? { expenseDate: { gte: range.start, lte: range.end } } : {}),
    },
    select: { truckId: true, amount: true, type: true },
  });

  const trucks = await prisma.truck.findMany({
    where: { businessId: ctx.session.businessId },
    select: {
      id: true,
      serialCode: true,
      plateNumber: true,
      status: true,
    },
    orderBy: { serialCode: "asc" },
  });

  // Aggregate by truck
  const agg = new Map<
    string,
    {
      tripCount: number;
      revenue: number;
      tripCost: number;
      grossProfit: number;
      expenses: number;
      expensesByType: Record<string, number>;
    }
  >();

  for (const truck of trucks) {
    agg.set(truck.id, {
      tripCount: 0,
      revenue: 0,
      tripCost: 0,
      grossProfit: 0,
      expenses: 0,
      expensesByType: { tyre: 0, service: 0, repair: 0, other: 0 },
    });
  }

  for (const t of trips) {
    const a = agg.get(t.truckId);
    if (!a) continue;
    a.tripCount += 1;
    a.revenue += Number(t.customerCharge);
    a.tripCost += Number(t.totalTripCost);
    a.grossProfit += Number(t.grossProfit);
  }

  for (const e of expenses) {
    const a = agg.get(e.truckId);
    if (!a) continue;
    const amt = Number(e.amount);
    a.expenses += amt;
    if (e.type in a.expensesByType) a.expensesByType[e.type] += amt;
    else a.expensesByType.other += amt;
  }

  const rows = trucks
    .map((truck) => {
      const a = agg.get(truck.id)!;
      const netProfit = a.grossProfit - a.expenses;
      return {
        id: truck.id,
        serialCode: truck.serialCode,
        plateNumber: truck.plateNumber,
        status: truck.status,
        tripCount: a.tripCount,
        revenue: a.revenue,
        tripCost: a.tripCost,
        grossProfit: a.grossProfit,
        expenses: a.expenses,
        expensesByType: a.expensesByType,
        netProfit,
        margin: a.revenue > 0 ? (netProfit / a.revenue) * 100 : 0,
      };
    })
    .sort((a, b) => b.netProfit - a.netProfit); // best to worst

  const totalNet = rows.reduce((s, r) => s + r.netProfit, 0);

  return (
    <PerTruckClient
      month={month ?? null}
      trucks={rows}
      totalNet={totalNet}
    />
  );
}
