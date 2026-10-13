import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getAuthContext, requirePermission } from "@/lib/rbac";
import { ok, fail, handleError } from "@/lib/api";

const bodySchema = z.object({
  permissionKeys: z.array(z.string()),
});

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "roles.manage");
    const { id } = await params;

    const role = await prisma.role.findFirst({
      where: { id, businessId: ctx.session.businessId },
    });
    if (!role) return fail("Role not found", 404);
    if (role.isSystem && role.name === "Owner") {
      return fail("The Owner role's permissions cannot be modified", 403);
    }

    const { permissionKeys } = bodySchema.parse(await req.json());

    const perms = await prisma.permission.findMany({
      where: { key: { in: permissionKeys } },
    });

    await prisma.$transaction(async (tx) => {
      await tx.rolePermission.deleteMany({ where: { roleId: id } });
      if (perms.length) {
        await tx.rolePermission.createMany({
          data: perms.map((p) => ({ roleId: id, permissionId: p.id })),
          skipDuplicates: true,
        });
      }
    });

    return ok({ success: true, permissionCount: perms.length });
  } catch (e) {
    return handleError(e);
  }
}
