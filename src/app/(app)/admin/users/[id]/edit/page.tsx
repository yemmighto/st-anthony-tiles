import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requirePagePermission } from "@/lib/rbac-server";
import EditUserClient from "./edit-client";

export default async function EditUserPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const ctx = await requirePagePermission("users.manage");
  const { id } = await params;

  const user = await prisma.user.findFirst({
    where: { id, businessId: ctx.session.businessId },
    include: {
      userRoles: { select: { roleId: true } },
      locationAccess: { select: { locationId: true } },
    },
  });
  if (!user) notFound();

  const [roles, branches] = await Promise.all([
    prisma.role.findMany({
      where: { businessId: ctx.session.businessId },
      orderBy: { name: "asc" },
      select: { id: true, name: true, description: true },
    }),
    prisma.location.findMany({
      where: { businessId: ctx.session.businessId, status: "active" },
      orderBy: { name: "asc" },
      select: { id: true, name: true, code: true, type: true },
    }),
  ]);

  return (
    <EditUserClient
      user={{
        id: user.id,
        name: user.name,
        email: user.email,
        status: user.status,
        roleIds: user.userRoles.map((r) => r.roleId),
        locationIds: user.locationAccess.map((l) => l.locationId),
      }}
      roles={roles}
      branches={branches}
      isSelf={user.id === ctx.session.userId}
    />
  );
}
