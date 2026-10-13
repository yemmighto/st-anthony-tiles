import { NextResponse } from "next/server";
import { AuthError } from "@/lib/rbac";

export function ok<T>(data: T, init?: ResponseInit) {
  return NextResponse.json({ data }, init);
}

export function created<T>(data: T) {
  return NextResponse.json({ data }, { status: 201 });
}

export function fail(message: string, status = 400, details?: unknown) {
  return NextResponse.json({ error: { message, details } }, { status });
}

/**
 * Central error translator for API routes.
 * Usage: try { ... } catch (e) { return handleError(e); }
 */
export function handleError(e: unknown) {
  if (e instanceof AuthError) return fail(e.message, e.status);
  if (e && typeof e === "object" && "issues" in e) {
    // ZodError-like
    return fail("Validation failed", 422, (e as { issues: unknown }).issues);
  }
  console.error("[api error]", e);
  return fail("Internal server error", 500);
}
