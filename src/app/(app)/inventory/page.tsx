import { prisma } from "@/lib/db";
import { requirePagePermission } from "@/lib/rbac-server";
import InventoryClient from "./inventory-client";

export default async function InventoryPage() {
  const ctx = await requirePagePermission("inventory.view");

  // Only locations this user can access
  const locations = await prisma.location.findMany({
    where: {
      businessId: ctx.session.businessId,
      id: { in: ctx.locationIds },
    },
    select: { id: true, name: true, code: true, type: true },
    orderBy: { name: "asc" },
  });

  return (
    <InventoryClient
      locations={locations}
      canAdjust={ctx.permissions.has("inventory.adjust")}
    />
  );
}
