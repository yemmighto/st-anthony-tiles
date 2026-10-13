import { prisma } from "@/lib/db";
import { requirePagePermission } from "@/lib/rbac-server";
import NewStockCountClient from "./new-client";

export default async function NewStockCountPage() {
  const ctx = await requirePagePermission("stock.count");

  const locations = await prisma.location.findMany({
    where: { businessId: ctx.session.businessId, id: { in: ctx.locationIds } },
    orderBy: { name: "asc" },
    select: { id: true, name: true, code: true },
  });

  return <NewStockCountClient locations={locations} />;
}
