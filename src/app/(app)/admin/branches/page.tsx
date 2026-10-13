import { prisma } from "@/lib/db";
import { requirePagePermission } from "@/lib/rbac-server";
import BranchesClient from "./branches-client";

export default async function BranchesPage() {
  const ctx = await requirePagePermission("branches.view");

  const branches = await prisma.location.findMany({
    where: { businessId: ctx.session.businessId },
    include: { _count: { select: { userAccess: true } } },
    orderBy: { createdAt: "asc" },
  });

  const canManage = ctx.permissions.has("branches.manage");

  return (
    <BranchesClient
      canManage={canManage}
      branches={branches.map((b) => ({
        id: b.id,
        name: b.name,
        code: b.code,
        type: b.type,
        address: b.address,
        status: b.status,
        userCount: b._count.userAccess,
      }))}
    />
  );
}
