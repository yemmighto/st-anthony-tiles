import { prisma } from "@/lib/db";
import { requirePagePermission } from "@/lib/rbac-server";
import TripPLClient from "./trip-pl-client";

type SearchParams = Promise<{
  from?: string;
  to?: string;
  truckId?: string;
  driverId?: string;
  status?: string;
  relatedOnly?: string;
}>;

export default async function TripPLPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const ctx = await requirePagePermission("services.reports.view");
  const { from, to, truckId, driverId, status, relatedOnly } = await searchParams;

  const dateFilter =
    from || to
      ? {
          tripDate: {
            ...(from ? { gte: new Date(from) } : {}),
            ...(to ? { lte: new Date(to + "T23:59:59") } : {}),
          },
        }
      : {};

  const where = {
    businessId: ctx.session.businessId,
    ...dateFilter,
    ...(truckId ? { truckId } : {}),
    ...(driverId ? { driverId } : {}),
    ...(status ? { status } : {}),
    ...(relatedOnly === "1" ? { relatedOrders: { some: {} } } : {}),
  };

  const [trips, trucks, drivers] = await Promise.all([
    prisma.trip.findMany({
      where,
      include: {
        truck: { select: { id: true, serialCode: true } },
        driver: { select: { id: true, name: true } },
        relatedOrders: { select: { id: true, orderNumber: true }, orderBy: { orderNumber: "asc" } },
      },
      orderBy: [{ tripDate: "desc" }, { createdAt: "desc" }],
      take: 1000,
    }),
    prisma.truck.findMany({
      where: { businessId: ctx.session.businessId },
      select: { id: true, serialCode: true },
      orderBy: { serialCode: "asc" },
    }),
    prisma.driver.findMany({
      where: { businessId: ctx.session.businessId },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
  ]);

  // Compute totals
  const totals = trips.reduce(
    (acc, t) => ({
      customerCharge: acc.customerCharge + Number(t.customerCharge),
      driverSalary: acc.driverSalary + Number(t.driverSalary),
      dispatchFee: acc.dispatchFee + Number(t.dispatchFee),
      managerFee: acc.managerFee + Number(t.managerFee),
      fuelCost: acc.fuelCost + Number(t.fuelCost),
      otherExpenses: acc.otherExpenses + Number(t.otherExpenses),
      totalTripCost: acc.totalTripCost + Number(t.totalTripCost),
      grossProfit: acc.grossProfit + Number(t.grossProfit),
      paidAmount: acc.paidAmount + Number(t.paidAmount),
      balanceDue: acc.balanceDue + Number(t.balanceDue),
    }),
    {
      customerCharge: 0,
      driverSalary: 0,
      dispatchFee: 0,
      managerFee: 0,
      fuelCost: 0,
      otherExpenses: 0,
      totalTripCost: 0,
      grossProfit: 0,
      paidAmount: 0,
      balanceDue: 0,
    }
  );

  // Build CSV URL from current filters
  const paramsString = new URLSearchParams(
    Object.entries({ from, to, truckId, driverId, status, relatedOnly }).filter(
      ([, v]) => v
    ) as [string, string][]
  ).toString();
  const csvHref = `/api/services/reports/trip-pl/csv${paramsString ? "?" + paramsString : ""}`;

  return (
    <TripPLClient
      trips={trips.map((t) => ({
        id: t.id,
        tripNumber: t.tripNumber,
        tripDate: t.tripDate.toISOString(),
        status: t.status,
        truck: t.truck,
        driver: t.driver,
        relatedOrders: t.relatedOrders,
        origin: t.origin,
        destination: t.destination,
        customerCharge: Number(t.customerCharge),
        driverSalary: Number(t.driverSalary),
        dispatchFee: Number(t.dispatchFee),
        managerFee: Number(t.managerFee),
        fuelLitres: Number(t.fuelLitres),
        fuelCost: Number(t.fuelCost),
        otherExpenses: Number(t.otherExpenses),
        totalTripCost: Number(t.totalTripCost),
        grossProfit: Number(t.grossProfit),
        paidAmount: Number(t.paidAmount),
        balanceDue: Number(t.balanceDue),
      }))}
      totals={totals}
      trucks={trucks}
      drivers={drivers}
      initialFilters={{ from, to, truckId, driverId, status, relatedOnly }}
      csvHref={csvHref}
    />
  );
}
