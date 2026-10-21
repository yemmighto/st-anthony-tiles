import { prisma } from "@/lib/db";
import { requirePagePermission } from "@/lib/rbac-server";
import TrucksClient from "./trucks-client";

export default async function TrucksPage() {
  const ctx = await requirePagePermission("services.view");

  const trucks = await prisma.truck.findMany({
    where: { businessId: ctx.session.businessId },
    include: { _count: { select: { trips: true } } },
    orderBy: { createdAt: "desc" },
  });

  return (
    <TrucksClient
      canManage={ctx.permissions.has("services.trucks.manage")}
      trucks={trucks.map((t) => ({
        id: t.id,
        serialCode: t.serialCode,
        plateNumber: t.plateNumber,
        make: t.make,
        model: t.model,
        year: t.year,
        capacityTons: t.capacityTons ? Number(t.capacityTons) : null,
        status: t.status,
        notes: t.notes,
        tripCount: t._count.trips,
      }))}
    />
  );
}
