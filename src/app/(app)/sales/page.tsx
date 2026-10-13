import { prisma } from "@/lib/db";
import { requirePagePermission } from "@/lib/rbac-server";
import SalesClient from "./sales-client";

export default async function SalesPage() {
  const ctx = await requirePagePermission("sales.view");

  const locations = await prisma.location.findMany({
    where: { businessId: ctx.session.businessId, id: { in: ctx.locationIds } },
    select: { id: true, name: true, code: true },
    orderBy: { name: "asc" },
  });

  return <SalesClient locations={locations} />;
}
