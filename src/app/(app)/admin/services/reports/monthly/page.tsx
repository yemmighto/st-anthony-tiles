import { prisma } from "@/lib/db";
import { requirePagePermission } from "@/lib/rbac-server";
import MonthlyClient from "./monthly-client";

type SearchParams = Promise<{ month?: string }>;

function monthRange(month: string): { start: Date; end: Date } {
  // month = "YYYY-MM"
  const [y, m] = month.split("-").map(Number);
  const start = new Date(Date.UTC(y, m - 1, 1, 0, 0, 0));
  const end = new Date(Date.UTC(y, m, 0, 23, 59, 59, 999));
  return { start, end };
}

export default async function MonthlyReportPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const ctx = await requirePagePermission("services.reports.view");
  const { month } = await searchParams;

  const currentMonth =
    month ?? new Date().toISOString().slice(0, 7); // YYYY-MM
  const { start, end } = monthRange(currentMonth);

  const trips = await prisma.trip.findMany({
    where: {
      businessId: ctx.session.businessId,
      tripDate: { gte: start, lte: end },
    },
    select: {
      customerCharge: true,
      paidAmount: true,
      balanceDue: true,
      driverSalary: true,
      dispatchFee: true,
      managerFee: true,
      fuelCost: true,
      otherExpenses: true,
      totalTripCost: true,
      grossProfit: true,
    },
  });

  // Non-recurrent expenses in month
  const expenses = await prisma.tripExpense.groupBy({
    by: ["type"],
    where: {
      businessId: ctx.session.businessId,
      expenseDate: { gte: start, lte: end },
    },
    _sum: { amount: true },
    _count: true,
  });

  const tripRevenue = trips.reduce(
    (s, t) => s + Number(t.customerCharge),
    0
  );
  const tripPaid = trips.reduce((s, t) => s + Number(t.paidAmount), 0);
  const tripBalance = trips.reduce((s, t) => s + Number(t.balanceDue), 0);
  const driverSalaries = trips.reduce(
    (s, t) => s + Number(t.driverSalary),
    0
  );
  const dispatchFees = trips.reduce(
    (s, t) => s + Number(t.dispatchFee),
    0
  );
  const managerFees = trips.reduce((s, t) => s + Number(t.managerFee), 0);
  const fuelCost = trips.reduce((s, t) => s + Number(t.fuelCost), 0);
  const otherTripCosts = trips.reduce(
    (s, t) => s + Number(t.otherExpenses),
    0
  );
  const totalTripCost = trips.reduce(
    (s, t) => s + Number(t.totalTripCost),
    0
  );
  const tripGrossProfit = trips.reduce(
    (s, t) => s + Number(t.grossProfit),
    0
  );

  const expensesByType = {
    tyre: 0,
    service: 0,
    repair: 0,
    other: 0,
  } as Record<string, number>;

  let nonRecurrentTotal = 0;
  for (const e of expenses) {
    const amt = Number(e._sum.amount ?? 0);
    nonRecurrentTotal += amt;
    if (e.type in expensesByType) {
      expensesByType[e.type] = amt;
    } else {
      expensesByType.other += amt;
    }
  }

  const netServicesProfit = tripGrossProfit - nonRecurrentTotal;

  return (
    <MonthlyClient
      month={currentMonth}
      data={{
        tripCount: trips.length,
        tripRevenue,
        tripPaid,
        tripBalance,
        driverSalaries,
        dispatchFees,
        managerFees,
        fuelCost,
        otherTripCosts,
        totalTripCost,
        tripGrossProfit,
        expensesByType,
        nonRecurrentTotal,
        netServicesProfit,
      }}
    />
  );
}
