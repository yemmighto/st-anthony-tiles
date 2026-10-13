import { prisma } from "@/lib/db";
import { requirePagePermission } from "@/lib/rbac-server";
import MovementsClient from "./movements-client";

export default async function MovementsPage() {
  const ctx = await requirePagePermission("inventory.view");

  const locations = await prisma.location.findMany({
    where: { businessId: ctx.session.businessId, id: { in: ctx.locationIds } },
    select: { id: true, name: true, code: true },
    orderBy: { name: "asc" },
  });

  return <MovementsClient locations={locations} />;
}
