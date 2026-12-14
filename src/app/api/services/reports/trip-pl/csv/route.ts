import { NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { getAuthContext, requirePermission } from "@/lib/rbac";

function csvEscape(v: unknown): string {
  if (v === null || v === undefined) return "";
  const s = String(v);
  if (s.includes(",") || s.includes('"') || s.includes("\n") || s.includes("\r")) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export async function GET(req: NextRequest) {
  const ctx = await getAuthContext();
  requirePermission(ctx, "services.reports.view");

  const sp = req.nextUrl.searchParams;
  const from = sp.get("from") || undefined;
  const to = sp.get("to") || undefined;
  const truckId = sp.get("truckId") || undefined;
  const driverId = sp.get("driverId") || undefined;
  const status = sp.get("status") || undefined;
  const relatedOnly = sp.get("relatedOnly") || undefined;

  const dateFilter =
    from || to
      ? {
          tripDate: {
            ...(from ? { gte: new Date(from) } : {}),
            ...(to ? { lte: new Date(to + "T23:59:59") } : {}),
          },
        }
      : {};

  const trips = await prisma.trip.findMany({
    where: {
      businessId: ctx.session.businessId,
      ...dateFilter,
      ...(truckId ? { truckId } : {}),
      ...(driverId ? { driverId } : {}),
      ...(status ? { status } : {}),
      ...(relatedOnly === "1" ? { relatedOrders: { some: {} } } : {}),
    },
    include: {
      truck: { select: { serialCode: true } },
      driver: { select: { name: true } },
      relatedOrders: { select: { orderNumber: true }, orderBy: { orderNumber: "asc" } },
    },
    orderBy: [{ tripDate: "desc" }, { createdAt: "desc" }],
    take: 5000,
  });

  const headers = [
    "Trip #",
    "Date",
    "Status",
    "Linked Order",
    "Truck",
    "Driver",
    "Origin",
    "Destination",
    "Revenue",
    "Driver Salary",
    "Dispatch Fee",
    "Manager Fee",
    "Fuel Litres",
    "Fuel Cost",
    "Other Expenses",
    "Total Cost",
    "Gross Profit",
    "Margin %",
    "Paid",
    "Balance Due",
  ];

  const rows = trips.map((t) => {
    const rev = Number(t.customerCharge);
    const profit = Number(t.grossProfit);
    const margin = rev > 0 ? ((profit / rev) * 100).toFixed(2) : "";
    return [
      t.tripNumber,
      t.tripDate.toISOString().slice(0, 10),
      t.status,
      t.relatedOrders.map((o) => o.orderNumber).join("; "),
      t.truck.serialCode,
      t.driver.name,
      t.origin,
      t.destination,
      rev.toFixed(2),
      Number(t.driverSalary).toFixed(2),
      Number(t.dispatchFee).toFixed(2),
      Number(t.managerFee).toFixed(2),
      Number(t.fuelLitres).toFixed(2),
      Number(t.fuelCost).toFixed(2),
      Number(t.otherExpenses).toFixed(2),
      Number(t.totalTripCost).toFixed(2),
      profit.toFixed(2),
      margin,
      Number(t.paidAmount).toFixed(2),
      Number(t.balanceDue).toFixed(2),
    ].map(csvEscape);
  });

  const csv = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
  const filename = `trip-pl-${new Date().toISOString().slice(0, 10)}.csv`;

  return new Response("\uFEFF" + csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
    },
  });
}
