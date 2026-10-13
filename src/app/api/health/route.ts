import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

/**
 * Lightweight health check for uptime monitors (BetterStack, UptimeRobot, etc.)
 *
 * GET /api/health
 *
 * Returns 200 with a JSON summary if the app + DB are healthy.
 * Returns 503 if the DB round-trip fails.
 *
 * No auth required. Never exposes sensitive data.
 */
export async function GET() {
  const startedAt = Date.now();
  let dbOk = false;
  let dbLatencyMs = 0;
  let dbError: string | null = null;

  try {
    const t0 = Date.now();
    await prisma.$queryRaw`SELECT 1`;
    dbLatencyMs = Date.now() - t0;
    dbOk = true;
  } catch (e) {
    dbError = e instanceof Error ? e.message : "Unknown DB error";
  }

  const payload = {
    status: dbOk ? "ok" : "degraded",
    uptimeSeconds: Math.floor(process.uptime()),
    timestamp: new Date().toISOString(),
    responseTimeMs: Date.now() - startedAt,
    checks: {
      database: {
        ok: dbOk,
        latencyMs: dbLatencyMs,
        ...(dbError ? { error: dbError } : {}),
      },
    },
    version: process.env.APP_VERSION ?? "dev",
  };

  return NextResponse.json(payload, { status: dbOk ? 200 : 503 });
}
