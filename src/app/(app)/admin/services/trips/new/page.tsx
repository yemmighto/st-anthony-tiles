import { prisma } from "@/lib/db";
import { requirePagePermission } from "@/lib/rbac-server";
import TripForm from "../trip-form";

export default async function NewTripPage() {
  const ctx = await requirePagePermission("services.trip.record");

  const [trucks, drivers] = await Promise.all([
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
  ]);

  return <TripForm mode="create" trucks={trucks} drivers={drivers} />;
}
