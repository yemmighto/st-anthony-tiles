import { redirect } from "next/navigation";
import { getAuthContext, AuthContext } from "@/lib/rbac";
import { getSession, clearSessionCookie } from "@/lib/auth";

/**
 * Server-component guard.
 *
 * If a session cookie exists but the user is invalid (disabled, deleted,
 * moved to another business), the cookie is cleared before redirecting
 * to /login. That prevents a redirect loop where the user appears logged
 * in but every page bounces them back.
 */
async function getValidContext(): Promise<AuthContext | null> {
  const ctx = await getAuthContext();
  if (ctx) return ctx;

  // Session cookie exists but is invalid — clear it
  const session = await getSession();
  if (session) {
    try {
      await clearSessionCookie();
    } catch {
      // ignore — cookies can't always be mutated from a Server Component,
      // but middleware will still keep the user out
    }
  }
  return null;
}

export async function requirePagePermission(
  permission: string | string[]
): Promise<AuthContext> {
  const ctx = await getValidContext();
  if (!ctx) redirect("/login");

  const needed = Array.isArray(permission) ? permission : [permission];
  const ok = needed.every((p) => ctx.permissions.has(p));
  if (!ok) redirect("/forbidden");

  return ctx;
}

export async function requireLogin(): Promise<AuthContext> {
  const ctx = await getValidContext();
  if (!ctx) redirect("/login");
  return ctx;
}
