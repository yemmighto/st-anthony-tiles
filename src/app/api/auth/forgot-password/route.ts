import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { createPasswordResetToken } from "@/lib/password-reset";
import { writeAudit } from "@/lib/audit";
import { rateLimit, clientKey, pruneExpired } from "@/lib/rate-limit";

// Per-IP limit: 3 reset requests per 15 minutes
const FORGOT_LIMIT = { max: 3, windowMs: 15 * 60_000 };

// Same response for every email to prevent user enumeration
const GENERIC_MESSAGE =
  "If an account exists for that email, a reset link has been generated.";

const schema = z.object({ email: z.string().email() });

export async function POST(req: NextRequest) {
  try {
    pruneExpired();

    const rl = rateLimit(clientKey(req, "forgot"), FORGOT_LIMIT);
    if (!rl.ok) {
      return NextResponse.json(
        {
          error: {
            message: `Too many reset requests. Try again in ${rl.retryAfterSeconds}s.`,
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

    const { email } = schema.parse(await req.json());

    const origin = req.nextUrl.origin;
    const result = await createPasswordResetToken(prisma, email, origin);

    if (result) {
      const target = await prisma.user.findUnique({
        where: { id: result.userId },
        select: { businessId: true },
      });
      if (target) {
        await writeAudit({
          businessId: target.businessId,
          userId: result.userId,
          action: "auth.password_reset_requested",
          entityType: "User",
          entityId: result.userId,
          ipAddress: req.headers.get("x-forwarded-for") || null,
          userAgent: req.headers.get("user-agent") || null,
        });
      }
    }

    const showLink = process.env.DEV_SHOW_RESET_LINK !== "false";

    return NextResponse.json({
      data: {
        message: GENERIC_MESSAGE,
        ...(showLink && result ? { resetUrl: result.resetUrl } : {}),
      },
    });
  } catch (e) {
    console.error("forgot-password error:", e);
    return NextResponse.json(
      { error: { message: "Something went wrong" } },
      { status: 500 }
    );
  }
}
