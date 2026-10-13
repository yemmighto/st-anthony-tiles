import { prisma } from "@/lib/db";
import { requirePagePermission } from "@/lib/rbac-server";
import StockCountsClient from "./stock-counts-client";

export default async function StockCountsPage() {
  const ctx = await requirePagePermission("inventory.view");

  const locations = await prisma.location.findMany({
    where: { businessId: ctx.session.businessId, id: { in: ctx.locationIds } },
    orderBy: { name: "asc" },
    select: { id: true, name: true, code: true },
  });

  return (
    <StockCountsClient
      locations={locations}
      canCreate={ctx.permissions.has("stock.count")}
      canApprove={ctx.permissions.has("inventory.adjust")}
    />
  );
}
