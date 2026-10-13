import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requirePagePermission } from "@/lib/rbac-server";
import RoleEditor from "./role-editor";

export default async function RoleEditPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requirePagePermission("roles.view");
  const { id } = await params;

  const role = await prisma.role.findFirst({
    where: { id, businessId: ctx.session.businessId },
    include: {
      rolePermissions: { include: { permission: true } },
    },
  });
  if (!role) notFound();

  const perms = await prisma.permission.findMany({
    orderBy: [{ category: "asc" }, { key: "asc" }],
  });

  const grouped: Record<string, { key: string; description: string }[]> = {};
  for (const p of perms) {
    grouped[p.category] ??= [];
    grouped[p.category].push({ key: p.key, description: p.description });
  }

  const assigned = new Set(role.rolePermissions.map((rp) => rp.permission.key));
  const canEdit = ctx.permissions.has("roles.manage") && !(role.isSystem && role.name === "Owner");

  return (
    <RoleEditor
      roleId={role.id}
      roleName={role.name}
      roleDescription={role.description}
      isSystem={role.isSystem}
      canEdit={canEdit}
      grouped={grouped}
      initiallyAssigned={Array.from(assigned)}
    />
  );
}
