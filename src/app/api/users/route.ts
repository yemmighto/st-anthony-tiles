import { NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { hashPassword } from "@/lib/password";
import { getAuthContext, requirePermission } from "@/lib/rbac";
import { createUserSchema } from "@/lib/validation";
import { ok, created, fail, handleError } from "@/lib/api";

export async function GET() {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "users.view");

    const users = await prisma.user.findMany({
      where: { businessId: ctx.session.businessId },
      select: {
        id: true,
        name: true,
        email: true,
        status: true,
        lastLoginAt: true,
        createdAt: true,
        userRoles: { include: { role: { select: { id: true, name: true } } } },
        locationAccess: {
          include: { location: { select: { id: true, name: true, code: true } } },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    return ok(users);
  } catch (e) {
    return handleError(e);
  }
}

export async function POST(req: NextRequest) {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "users.manage");

    const body = await req.json();
    const input = createUserSchema.parse(body);

    const existing = await prisma.user.findUnique({ where: { email: input.email } });
    if (existing) return fail("A user with this email already exists", 409);

    const passwordHash = await hashPassword(input.password);

    const user = await prisma.$transaction(async (tx) => {
      const u = await tx.user.create({
        data: {
          businessId: ctx.session.businessId,
          name: input.name,
          email: input.email,
          passwordHash,
        },
      });

      if (input.roleIds.length) {
        await tx.userRole.createMany({
          data: input.roleIds.map((roleId) => ({ userId: u.id, roleId, locationId: null })),
          skipDuplicates: true,
        });
      }

      if (input.locationIds.length) {
        await tx.userLocationAccess.createMany({
          data: input.locationIds.map((locationId) => ({ userId: u.id, locationId })),
          skipDuplicates: true,
        });
      }

      return u;
    });

    return created({
      id: user.id,
      name: user.name,
      email: user.email,
      status: user.status,
    });
  } catch (e) {
    return handleError(e);
  }
}
