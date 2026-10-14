import { NextResponse } from "next/server";
import { getAuthContext } from "@/lib/rbac";

/**
 * Sentry smoke test.
 * Requires login (so random visitors can't trigger it).
 * Returns a 500 error — Sentry captures it in production.
 */
export async function GET() {
  const ctx = await getAuthContext();
  if (!ctx) {
    return NextResponse.json(
      { error: { message: "Unauthorized" } },
      { status: 401 }
    );
  }

  throw new Error("Sentry test error — safe to ignore, fired manually");
}
