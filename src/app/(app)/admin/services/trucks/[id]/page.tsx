import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requirePagePermission } from "@/lib/rbac-server";
import TruckDetailClient from "./truck-detail-client";

export default async function TruckDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const ctx = await requirePagePermission("services.view");
  const { id } = await params;

  const truck = await prisma.truck.findFirst({
    where: { id, businessId: ctx.session.businessId },
    include: {
      trips: {
        orderBy: { tripDate: "desc" },
        take: 30,
        include: { driver: { select: { id: true, name: true } } },
      },
      expenses: {
        orderBy: { expenseDate: "desc" },
        take: 50,
        include: { trip: { select: { id: true, tripNumber: true } } },
      },
      _count: { select: { trips: true } },
    },
  });

  if (!truck) notFound();

  const [tripStats, expenseTotal] = await Promise.all([
    prisma.trip.aggregate({
      where: { truckId: id, businessId: ctx.session.businessId },
      _sum: {
        customerCharge: true,
        totalTripCost: true,
        grossProfit: true,
      },
      _count: true,
    }),
    prisma.tripExpense.aggregate({
      where: { truckId: id, businessId: ctx.session.businessId },
      _sum: { amount: true },
    }),
  ]);

  return (
    <TruckDetailClient
      canManage={ctx.permissions.has("services.trucks.manage")}
      canRecordExpense={ctx.permissions.has("services.expenses.record")}
      truck={{
        id: truck.id,
        serialCode: truck.serialCode,
        plateNumber: truck.plateNumber,
        make: truck.make,
        model: truck.model,
        year: truck.year,
        capacityTons: truck.capacityTons ? Number(truck.capacityTons) : null,
        status: truck.status,
        notes: truck.notes,
        tripCount: truck._count.trips,
      }}
      stats={{
        totalTrips: tripStats._count,
        totalRevenue: Number(tripStats._sum.customerCharge ?? 0),
        totalCost: Number(tripStats._sum.totalTripCost ?? 0),
        totalProfit: Number(tripStats._sum.grossProfit ?? 0),
        totalExpenses: Number(expenseTotal._sum.amount ?? 0),
      }}
      trips={truck.trips.map((t) => ({
        id: t.id,
        tripNumber: t.tripNumber,
        tripDate: t.tripDate.toISOString(),
        status: t.status,
        driver: t.driver,
        origin: t.origin,
        destination: t.destination,
        customerCharge: Number(t.customerCharge),
        grossProfit: Number(t.grossProfit),
        balanceDue: Number(t.balanceDue),
      }))}
      expenses={truck.expenses.map((e) => ({
        id: e.id,
        type: e.type,
        description: e.description,
        amount: Number(e.amount),
        expenseDate: e.expenseDate.toISOString(),
        notes: e.notes,
        trip: e.trip ? { id: e.trip.id, tripNumber: e.trip.tripNumber } : null,
      }))}
    />
  );
}
