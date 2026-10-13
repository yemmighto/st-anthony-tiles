import { prisma } from "@/lib/db";
import { requirePagePermission } from "@/lib/rbac-server";
import BrandsClient from "./brands-client";

export default async function BrandsPage() {
  const ctx = await requirePagePermission("products.view");

  const rows = await prisma.brand.findMany({
    where: { businessId: ctx.session.businessId },
    include: { _count: { select: { products: true } } },
    orderBy: { name: "asc" },
  });

  return (
    <BrandsClient
      canManage={ctx.permissions.has("products.manage")}
      brands={rows.map((r) => ({ id: r.id, name: r.name, productCount: r._count.products }))}
    />
  );
}
