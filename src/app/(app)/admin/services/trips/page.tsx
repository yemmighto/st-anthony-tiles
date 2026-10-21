import { prisma } from "@/lib/db";
import { requirePagePermission } from "@/lib/rbac-server";
import TripsClient from "./trips-client";

export default async function TripsPage() {
  const ctx = await requirePagePermission("services.view");

  const trips = await prisma.trip.findMany({
    where: { businessId: ctx.session.businessId },
    include: {
      truck: { select: { id: true, serialCode: true } },
      driver: { select: { id: true, name: true } },
    },
    orderBy: [{ tripDate: "desc" }, { createdAt: "desc" }],
    take: 300,
  });

  return (
    <TripsClient
      canRecord={ctx.permissions.has("services.trip.record")}
      trips={trips.map((t) => ({
        id: t.id,
        tripNumber: t.tripNumber,
        tripDate: t.tripDate.toISOString(),
        status: t.status,
        truck: t.truck,
        driver: t.driver,
        customerName: t.customerName,
        origin: t.origin,
        destination: t.destination,
        customerCharge: Number(t.customerCharge),
        totalTripCost: Number(t.totalTripCost),
        grossProfit: Number(t.grossProfit),
        balanceDue: Number(t.balanceDue),
      }))}
    />
  );
}
