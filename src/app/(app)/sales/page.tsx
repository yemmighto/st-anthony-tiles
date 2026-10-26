import { prisma } from "@/lib/db";
import { requirePagePermission } from "@/lib/rbac-server";
import { getRemarkPresets } from "@/lib/remark-presets";
import SalesClient from "./sales-client";

export default async function SalesPage() {
  const ctx = await requirePagePermission("sales.view");

  const [locations, business] = await Promise.all([
    prisma.location.findMany({
      where: { businessId: ctx.session.businessId, id: { in: ctx.locationIds } },
      select: { id: true, name: true, code: true },
      orderBy: { name: "asc" },
    }),
    prisma.business.findUnique({
      where: { id: ctx.session.businessId },
      select: { settings: true },
    }),
  ]);

  const remarkPresets = getRemarkPresets(business?.settings);

  return <SalesClient locations={locations} remarkPresets={remarkPresets} />;
}
