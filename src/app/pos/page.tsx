import { prisma } from "@/lib/db";
import { requirePagePermission } from "@/lib/rbac-server";
import PosClient from "./pos-client";
import { getRemarkPresets } from "@/lib/remark-presets";

export default async function PosPage() {
  const ctx = await requirePagePermission("sales.create");

  const locations = await prisma.location.findMany({
    where: { businessId: ctx.session.businessId, id: { in: ctx.locationIds } },
    select: { id: true, name: true, code: true },
    orderBy: { name: "asc" },
  });

  const canDiscount = ctx.permissions.has("discount.give");

  const business = await prisma.business.findUnique({
    where: { id: ctx.session.businessId },
    select: { settings: true },
  });
  const remarkPresets = getRemarkPresets(business?.settings);

  return (
    <PosClient
      user={{ name: ctx.session.name, email: ctx.session.email }}
      locations={locations}
      remarkPresets={remarkPresets}
      canDiscount={canDiscount}
    />
  );
}
