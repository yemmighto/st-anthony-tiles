import { prisma } from "@/lib/db";
import { getSession, clearSessionCookie, SessionPayload } from "@/lib/auth";

export class AuthError extends Error {
  status: number;
  constructor(message: string, status = 401) {
    super(message);
    this.status = status;
  }
}

export type AuthContext = {
  session: SessionPayload;
  permissions: Set<string>;
  locationIds: string[];
};

/**
 * Loads the current session, verifies the user is still active, and
 * computes the effective permissions + branch access from the DB.
 *
 * Returns null when:
 *   - No session cookie
 *   - Cookie is invalid / expired
 *   - User has been deleted
 *   - User has been disabled
 *   - User has been moved to a different business
 *
 * This means "disable user" takes effect immediately on every request —
 * the backend recomputes everything from the DB every time.
 */
export async function getAuthContext(): Promise<AuthContext | null> {
  const session = await getSession();
  if (!session) return null;

  // Verify the user is still valid — prevents disabled users from
  // continuing to use their old session cookie.
  const user = await prisma.user.findUnique({
    where: { id: session.userId },
    select: {
      id: true,
      status: true,
      businessId: true,
      email: true,
      name: true,
    },
  });

  if (!user) return null;
  if (user.status !== "active") return null;
  if (user.businessId !== session.businessId) return null;

  const [userRoles, locationAccess] = await Promise.all([
    prisma.userRole.findMany({
      where: { userId: user.id },
      include: {
        role: {
          include: {
            rolePermissions: { include: { permission: true } },
          },
        },
      },
    }),
    prisma.userLocationAccess.findMany({
      where: { userId: user.id },
      select: { locationId: true },
    }),
  ]);

  const permissions = new Set<string>();
  for (const ur of userRoles) {
    for (const rp of ur.role.rolePermissions) {
      permissions.add(rp.permission.key);
    }
  }

  // Return the freshest user data in the session so name/email reflects
  // any recent edit.
  return {
    session: {
      userId: user.id,
      businessId: user.businessId,
      email: user.email,
      name: user.name,
    },
    permissions,
    locationIds: locationAccess.map((l) => l.locationId),
  };
}

export function hasPermission(ctx: AuthContext, key: string): boolean {
  return ctx.permissions.has(key);
}

export function requirePermission(
  ctx: AuthContext | null,
  key: string
): asserts ctx is AuthContext {
  if (!ctx) throw new AuthError("Unauthorized", 401);
  if (!ctx.permissions.has(key)) throw new AuthError("Forbidden", 403);
}

export function canAccessLocation(ctx: AuthContext, locationId: string): boolean {
  return ctx.locationIds.includes(locationId);
}

export function requireLocationAccess(ctx: AuthContext, locationId: string) {
  if (!canAccessLocation(ctx, locationId)) {
    throw new AuthError("Forbidden: no access to this location", 403);
  }
}
