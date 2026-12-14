import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requirePagePermission } from "@/lib/rbac-server";
import TripDetailClient from "./trip-detail-client";

export default async function TripDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requirePagePermission("services.view");
  const { id } = await params;

  const trip = await prisma.trip.findFirst({
    where: { id, businessId: ctx.session.businessId },
    include: {
      truck: true,
      driver: true,
      customer: { select: { id: true, name: true, phone: true } },
      relatedOrders: { select: { id: true, orderNumber: true }, orderBy: { orderNumber: "asc" } },
      expenses: { orderBy: { expenseDate: "desc" } },
      createdByUser: { select: { name: true } },
    },
  });
  if (!trip) notFound();

  const balanceDue = Number(trip.balanceDue);
  const canRecordPayment =
    ctx.permissions.has("services.trip.edit") && balanceDue > 0.01;
  const canRecordExpense = ctx.permissions.has("services.expenses.record");

  return (
    <TripDetailClient
      canEdit={ctx.permissions.has("services.trip.edit")}
      canDelete={ctx.permissions.has("services.trip.edit") && trip.status !== "paid"}
      canRecordPayment={canRecordPayment}
      canRecordExpense={canRecordExpense}
      trip={{
        id: trip.id,
        tripNumber: trip.tripNumber,
        tripDate: trip.tripDate.toISOString(),
        status: trip.status,
        truck: {
          id: trip.truck.id,
          serialCode: trip.truck.serialCode,
          plateNumber: trip.truck.plateNumber,
        },
        driver: {
          id: trip.driver.id,
          name: trip.driver.name,
          phone: trip.driver.phone,
        },
        customer: trip.customer
          ? { id: trip.customer.id, name: trip.customer.name, phone: trip.customer.phone }
          : null,
        customerName: trip.customerName,
        customerPhone: trip.customerPhone,
        origin: trip.origin,
        destination: trip.destination,
        distanceKm: trip.distanceKm ? Number(trip.distanceKm) : null,
        loadDescription: trip.loadDescription,
        loadWeightTons: trip.loadWeightTons ? Number(trip.loadWeightTons) : null,
        relatedOrders: trip.relatedOrders,
        customerCharge: Number(trip.customerCharge),
        paidAmount: Number(trip.paidAmount),
        balanceDue: Number(trip.balanceDue),
        driverSalary: Number(trip.driverSalary),
        dispatchFee: Number(trip.dispatchFee),
        managerFee: Number(trip.managerFee),
        fuelLitres: Number(trip.fuelLitres),
        dieselPricePerLitre: Number(trip.dieselPricePerLitre),
        fuelCost: Number(trip.fuelCost),
        otherExpenses: Number(trip.otherExpenses),
        totalTripCost: Number(trip.totalTripCost),
        grossProfit: Number(trip.grossProfit),
        notes: trip.notes,
        createdBy: trip.createdByUser.name,
        createdAt: trip.createdAt.toISOString(),
        expenses: trip.expenses.map((e) => ({
          id: e.id,
          type: e.type,
          description: e.description,
          amount: Number(e.amount),
          expenseDate: e.expenseDate.toISOString(),
        })),
      }}
    />
  );
}
