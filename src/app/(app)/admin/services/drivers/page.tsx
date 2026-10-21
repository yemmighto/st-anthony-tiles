import { prisma } from "@/lib/db";
import { requirePagePermission } from "@/lib/rbac-server";
import DriversClient from "./drivers-client";

export default async function DriversPage() {
  const ctx = await requirePagePermission("services.view");

  const drivers = await prisma.driver.findMany({
    where: { businessId: ctx.session.businessId },
    include: { _count: { select: { trips: true } } },
    orderBy: { createdAt: "desc" },
  });

  return (
    <DriversClient
      canManage={ctx.permissions.has("services.drivers.manage")}
      drivers={drivers.map((d) => ({
        id: d.id,
        name: d.name,
        phone: d.phone,
        licenseNumber: d.licenseNumber,
        address: d.address,
        status: d.status,
        notes: d.notes,
        tripCount: d._count.trips,
      }))}
    />
  );
}
