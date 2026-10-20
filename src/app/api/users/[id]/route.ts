import { NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { getAuthContext, requirePermission } from "@/lib/rbac";
import { updateUserSchema, changePasswordSchema } from "@/lib/validation";
import { hashPassword } from "@/lib/password";
import { ok, fail, handleError } from "@/lib/api";

// ── GET ─────────────────────────────────────────────
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "users.view");
    const { id } = await params;

    const user = await prisma.user.findFirst({
      where: { id, businessId: ctx.session.businessId },
      select: {
        id: true,
        name: true,
        email: true,
        status: true,
        createdAt: true,
        lastLoginAt: true,
        userRoles: { include: { role: { select: { id: true, name: true } } } },
        locationAccess: {
          include: { location: { select: { id: true, name: true, code: true } } },
        },
      },
    });

    if (!user) return fail("User not found", 404);
    return ok(user);
  } catch (e) {
    return handleError(e);
  }
}

// ── PATCH ───────────────────────────────────────────
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "users.manage");
    const { id } = await params;

    const existing = await prisma.user.findFirst({
      where: { id, businessId: ctx.session.businessId },
    });
    if (!existing) return fail("User not found", 404);

    const body = await req.json();

    // ── Password reset path ────────────────────────
    if (body.password) {
      const { password } = changePasswordSchema.parse(body);
      const passwordHash = await hashPassword(password);
      await prisma.user.update({ where: { id }, data: { passwordHash } });
      return ok({ success: true, passwordChanged: true });
    }

    // ── Normal update path ─────────────────────────
    const input = updateUserSchema.parse(body);

    // Guard: cannot disable yourself
    if (input.status === "disabled" && id === ctx.session.userId) {
      return fail("You cannot disable your own account", 403);
    }

    // Validate that every roleId and locationId belongs to THIS business.
    if (input.roleIds && input.roleIds.length) {
      const validRoles = await prisma.role.findMany({
        where: { id: { in: input.roleIds }, businessId: ctx.session.businessId },
        select: { id: true },
      });
      if (validRoles.length !== input.roleIds.length) {
        return fail("One or more roles are invalid for this business", 400);
      }
    }
    if (input.locationIds && input.locationIds.length) {
      const validLocations = await prisma.location.findMany({
        where: { id: { in: input.locationIds }, businessId: ctx.session.businessId },
        select: { id: true },
      });
      if (validLocations.length !== input.locationIds.length) {
        return fail("One or more branches are invalid for this business", 400);
      }
    }

    await prisma.$transaction(async (tx) => {
      if (input.name !== undefined || input.status !== undefined) {
        await tx.user.update({
          where: { id },
          data: {
            name: input.name ?? undefined,
            status: input.status ?? undefined,
          },
        });
      }

      if (input.roleIds) {
        await tx.userRole.deleteMany({ where: { userId: id } });
        if (input.roleIds.length) {
          await tx.userRole.createMany({
            data: input.roleIds.map((roleId) => ({
              userId: id,
              roleId,
              locationId: null,
            })),
            skipDuplicates: true,
          });
        }
      }

      if (input.locationIds) {
        await tx.userLocationAccess.deleteMany({ where: { userId: id } });
        if (input.locationIds.length) {
          await tx.userLocationAccess.createMany({
            data: input.locationIds.map((locationId) => ({
              userId: id,
              locationId,
            })),
            skipDuplicates: true,
          });
        }
      }
    });

    return ok({ success: true });
  } catch (e) {
    return handleError(e);
  }
}
