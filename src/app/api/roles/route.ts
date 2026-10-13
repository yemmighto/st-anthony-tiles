import { prisma } from "@/lib/db";
import { getAuthContext, requirePermission } from "@/lib/rbac";
import { ok, handleError } from "@/lib/api";

export async function GET() {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "roles.view");

    const roles = await prisma.role.findMany({
      where: { businessId: ctx.session.businessId },
      include: {
        rolePermissions: { include: { permission: true } },
        _count: { select: { userRoles: true } },
      },
      orderBy: { name: "asc" },
    });

    return ok(
      roles.map((r) => ({
        id: r.id,
        name: r.name,
        description: r.description,
        isSystem: r.isSystem,
        userCount: r._count.userRoles,
        permissions: r.rolePermissions.map((rp) => rp.permission.key).sort(),
      }))
    );
  } catch (e) {
    return handleError(e);
  }
}
