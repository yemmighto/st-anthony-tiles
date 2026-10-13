import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { hashPassword } from "@/lib/password";
import { consumeResetToken, validateResetToken } from "@/lib/password-reset";
import { writeAudit } from "@/lib/audit";
import { rateLimit, clientKey, pruneExpired } from "@/lib/rate-limit";

// Per-IP limit: 10 reset attempts per 15 minutes
const RESET_LIMIT = { max: 10, windowMs: 15 * 60_000 };

const schema = z.object({
  token: z.string().min(10),
  newPassword: z.string().min(6, "Password must be at least 6 characters"),
});

export async function POST(req: NextRequest) {
  try {
    pruneExpired();

    const rl = rateLimit(clientKey(req, "reset"), RESET_LIMIT);
    if (!rl.ok) {
      return NextResponse.json(
        {
          error: {
            message: `Too many reset attempts. Try again in ${rl.retryAfterSeconds}s.`,
          },
        },
        {
          status: 429,
          headers: {
            "Retry-After": String(rl.retryAfterSeconds),
            "X-RateLimit-Remaining": "0",
          },
        }
      );
    }

    const input = schema.parse(await req.json());

    const row = await validateResetToken(prisma, input.token);
    if (!row) {
      return NextResponse.json(
        { error: { message: "This reset link is invalid or has expired" } },
        { status: 400 }
      );
    }

    const passwordHash = await hashPassword(input.newPassword);
    const ok = await consumeResetToken(prisma, input.token, passwordHash);
    if (!ok) {
      return NextResponse.json(
        { error: { message: "Could not reset password" } },
        { status: 500 }
      );
    }

    await writeAudit({
      businessId: row.businessId,
      userId: row.userId,
      action: "auth.password_reset_completed",
      entityType: "User",
      entityId: row.userId,
      ipAddress: req.headers.get("x-forwarded-for") || null,
      userAgent: req.headers.get("user-agent") || null,
    });

    return NextResponse.json({
      data: { message: "Password updated. You can now sign in." },
    });
  } catch (e) {
    console.error("reset-password error:", e);
    return NextResponse.json(
      { error: { message: "Something went wrong" } },
      { status: 500 }
    );
  }
}
