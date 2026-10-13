import { prisma } from "@/lib/db";
import { requirePagePermission } from "@/lib/rbac-server";
import PosClient from "./pos-client";

export default async function PosPage() {
  const ctx = await requirePagePermission("sales.create");

  const locations = await prisma.location.findMany({
    where: { businessId: ctx.session.businessId, id: { in: ctx.locationIds } },
    select: { id: true, name: true, code: true },
    orderBy: { name: "asc" },
  });

  const canDiscount = ctx.permissions.has("discount.give");

  return (
    <PosClient
      user={{ name: ctx.session.name, email: ctx.session.email }}
      locations={locations}
      canDiscount={canDiscount}
    />
  );
}
