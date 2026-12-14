import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requirePagePermission } from "@/lib/rbac-server";
import TripForm from "../../trip-form";

export default async function EditTripPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requirePagePermission("services.trip.edit");
  const { id } = await params;

  const trip = await prisma.trip.findFirst({
    where: { id, businessId: ctx.session.businessId },
    include: {
      relatedOrders: { select: { id: true } },
    },
  });
  if (!trip) notFound();

  const [trucks, drivers, orders] = await Promise.all([
    prisma.truck.findMany({
      where: { businessId: ctx.session.businessId, status: "active" },
      select: { id: true, serialCode: true, plateNumber: true },
      orderBy: { serialCode: "asc" },
    }),
    prisma.driver.findMany({
      where: { businessId: ctx.session.businessId, status: "active" },
      select: { id: true, name: true, phone: true },
      orderBy: { name: "asc" },
    }),
    prisma.order.findMany({
      where: {
        businessId: ctx.session.businessId,
        status: { notIn: ["cancelled"] },
      },
      select: {
        id: true,
        orderNumber: true,
        status: true,
        invoiceTotal: true,
        customer: { select: { name: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 500,
    }),
  ]);

  return (
    <TripForm
      mode="edit"
      trucks={trucks}
      drivers={drivers}
      orders={orders.map((o) => ({
        id: o.id,
        orderNumber: o.orderNumber,
        status: o.status,
        invoiceTotal: Number(o.invoiceTotal),
        customerName: o.customer.name,
      }))}
      initial={{
        id: trip.id,
        tripNumber: trip.tripNumber,
        tripDate: trip.tripDate.toISOString(),
        status: trip.status,
        truckId: trip.truckId,
        driverId: trip.driverId,
        customerId: trip.customerId,
        customerName: trip.customerName,
        customerPhone: trip.customerPhone,
        origin: trip.origin,
        destination: trip.destination,
        distanceKm: trip.distanceKm ? Number(trip.distanceKm) : null,
        loadDescription: trip.loadDescription,
        loadWeightTons: trip.loadWeightTons ? Number(trip.loadWeightTons) : null,
        relatedOrderIds: trip.relatedOrders.map((o) => o.id),
        customerCharge: Number(trip.customerCharge),
        paidAmount: Number(trip.paidAmount),
        driverSalary: Number(trip.driverSalary),
        dispatchFee: Number(trip.dispatchFee),
        managerFee: Number(trip.managerFee),
        fuelLitres: Number(trip.fuelLitres),
        dieselPricePerLitre: Number(trip.dieselPricePerLitre),
        otherExpenses: Number(trip.otherExpenses),
        notes: trip.notes,
      }}
    />
  );
}
