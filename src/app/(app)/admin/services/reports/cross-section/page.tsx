import { prisma } from "@/lib/db";
import { requirePagePermission } from "@/lib/rbac-server";
import CrossSectionClient from "./cross-section-client";

type SearchParams = Promise<{ month?: string }>;

function monthRange(month: string): { start: Date; end: Date } {
  const [y, m] = month.split("-").map(Number);
  const start = new Date(Date.UTC(y, m - 1, 1, 0, 0, 0));
  const end = new Date(Date.UTC(y, m, 0, 23, 59, 59, 999));
  return { start, end };
}

export default async function CrossSectionPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const ctx = await requirePagePermission("services.reports.view");
  const { month } = await searchParams;

  const currentMonth = month ?? new Date().toISOString().slice(0, 7);
  const { start, end } = monthRange(currentMonth);
  const businessId = ctx.session.businessId;

  // ── RETAIL ──
  const retailAgg = await prisma.sale.aggregate({
    where: {
      businessId,
      status: "finalized",
      orderId: null, // exclude sales that are settlements of wholesale orders
      finalizedAt: { gte: start, lte: end },
    },
    _sum: { total: true, discountTotal: true, taxTotal: true },
    _count: true,
  });

  const retailCogsRows = await prisma.$queryRaw<
    Array<{ cogs: unknown }>
  >`
    SELECT SUM(sl.quantity * COALESCE(sl."unitCostSnapshot", pv."purchaseCost", 0)) AS cogs
    FROM sale_lines sl
    JOIN sales s ON s.id = sl."saleId"
    LEFT JOIN product_variants pv ON pv.id = sl."productVariantId"
    WHERE s."businessId" = ${businessId}
      AND s.status = 'finalized'
      AND s."orderId" IS NULL
      AND s."finalizedAt" >= ${start}
      AND s."finalizedAt" <= ${end}
  `;
  const retailCogs = Number(retailCogsRows[0]?.cogs ?? 0);

  const retailRevenue = Number(retailAgg._sum.total ?? 0);
  const retailGrossProfit = retailRevenue - retailCogs;
  const retailSaleCount = retailAgg._count;

  // ── DISTRIBUTOR ──
  // Recognized revenue = orders that have reached invoiced or closed status
  const orderAgg = await prisma.order.aggregate({
    where: {
      businessId,
      status: { in: ["invoiced", "closed"] },
      orderDate: { gte: start, lte: end },
    },
    _sum: {
      invoiceTotal: true,
      supplierCostTotal: true,
      deliveryCostPaidByUs: true,
      otherExpensesTotal: true,
      grossProfit: true,
    },
    _count: true,
  });

  const distributorRevenue = Number(orderAgg._sum.invoiceTotal ?? 0);
  const distributorSupplierCost = Number(orderAgg._sum.supplierCostTotal ?? 0);
  const distributorDelivery = Number(orderAgg._sum.deliveryCostPaidByUs ?? 0);
  const distributorOther = Number(orderAgg._sum.otherExpensesTotal ?? 0);
  const distributorGrossProfit = Number(orderAgg._sum.grossProfit ?? 0);
  const distributorOrderCount = orderAgg._count;

  // ── SERVICES ──
  const trips = await prisma.trip.findMany({
    where: {
      businessId,
      tripDate: { gte: start, lte: end },
    },
    select: {
      customerCharge: true,
      totalTripCost: true,
      grossProfit: true,
    },
  });

  const servicesRevenue = trips.reduce(
    (s, t) => s + Number(t.customerCharge),
    0
  );
  const servicesTripCost = trips.reduce(
    (s, t) => s + Number(t.totalTripCost),
    0
  );
  const servicesTripGrossProfit = trips.reduce(
    (s, t) => s + Number(t.grossProfit),
    0
  );

  const servicesExpenses = await prisma.tripExpense.aggregate({
    where: {
      businessId,
      expenseDate: { gte: start, lte: end },
    },
    _sum: { amount: true },
  });
  const servicesNonRecurrent = Number(servicesExpenses._sum.amount ?? 0);
  const servicesNetProfit = servicesTripGrossProfit - servicesNonRecurrent;

  // ── BUSINESS OVERHEADS (unallocated) ──
  // All Expenses in the month, excluding only "rejected". These are the
  // general business costs (rent, salaries, utilities, etc.) that aren't
  // tied to any specific revenue section.
  const overheadAgg = await prisma.expense.aggregate({
    where: {
      businessId,
      expenseDate: { gte: start, lte: end },
      status: { not: "rejected" },
    },
    _sum: { amount: true },
    _count: true,
  });
  const overheads = Number(overheadAgg._sum.amount ?? 0);
  const overheadCount = overheadAgg._count;

  // ── GRAND TOTALS ──
  const sectionsTotal =
    retailGrossProfit + distributorGrossProfit + servicesNetProfit;
  const netBusinessProfit = sectionsTotal - overheads;

  return (
    <CrossSectionClient
      month={currentMonth}
      data={{
        retail: {
          saleCount: retailSaleCount,
          revenue: retailRevenue,
          cogs: retailCogs,
          grossProfit: retailGrossProfit,
        },
        distributor: {
          orderCount: distributorOrderCount,
          revenue: distributorRevenue,
          supplierCost: distributorSupplierCost,
          delivery: distributorDelivery,
          other: distributorOther,
          grossProfit: distributorGrossProfit,
        },
        services: {
          tripCount: trips.length,
          revenue: servicesRevenue,
          tripCost: servicesTripCost,
          nonRecurrent: servicesNonRecurrent,
          netProfit: servicesNetProfit,
        },
        overheads: {
          count: overheadCount,
          total: overheads,
        },
        sectionsTotal,
        netBusinessProfit,
      }}
    />
  );
}
