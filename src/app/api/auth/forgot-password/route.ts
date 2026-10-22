import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { createPasswordResetToken } from "@/lib/password-reset";
import { writeAudit } from "@/lib/audit";
import { rateLimit, clientKey, pruneExpired } from "@/lib/rate-limit";
import { sendEmail, emailConfigured } from "@/lib/email";
import { passwordResetEmail } from "@/lib/email-templates";

// Per-IP limit: 3 reset requests per 15 minutes
const FORGOT_LIMIT = { max: 3, windowMs: 15 * 60_000 };

// Same response for every email to prevent user enumeration
const GENERIC_MESSAGE =
  "If an account exists for that email, a password reset link has been sent.";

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
    console.log("[forgot-password] request for:", JSON.stringify(email));

    const origin = req.nextUrl.origin;
    const result = await createPasswordResetToken(prisma, email, origin);

    if (result) {
      // Load the user for the greeting name + businessId for audit
      const user = await prisma.user.findUnique({
        where: { id: result.userId },
        select: { name: true, businessId: true, email: true },
      });

      if (user) {
        // Audit log
        await writeAudit({
          businessId: user.businessId,
          userId: result.userId,
          action: "auth.password_reset_requested",
          entityType: "User",
          entityId: result.userId,
          ipAddress: req.headers.get("x-forwarded-for") || null,
          userAgent: req.headers.get("user-agent") || null,
        });

        // Send email (best effort — never leak delivery failure to client)
        if (emailConfigured()) {
          try {
            // Look up the business name so the email is branded per-tenant
            const biz = await prisma.business.findUnique({
              where: { id: user.businessId },
              select: { name: true, settings: true },
            });
            const bizSettings =
              biz?.settings && typeof biz.settings === "object"
                ? (biz.settings as Record<string, unknown>)
                : {};
            const primaryColor =
              typeof bizSettings.brandColor === "string" && bizSettings.brandColor
                ? bizSettings.brandColor
                : "#0F3D5C";
            const { subject, html, text } = passwordResetEmail({
              name: user.name,
              businessName: biz?.name ?? "ERP",
              primaryColor,
              resetUrl: result.resetUrl,
              expiresInMinutes: 60,
            });
            const sendResult = await sendEmail({
              to: user.email,
              subject,
              html,
              text,
              fromName: biz?.name ?? "ERP",
            });
            if (!sendResult.ok) {
              console.error(
                "[forgot-password] email send failed for",
                user.email,
                "→",
                sendResult.error
              );
            } else {
              console.log(
                "[forgot-password] email sent to",
                user.email,
                "· messageId:",
                sendResult.messageId
              );
            }
          } catch (e) {
            console.error("[forgot-password] email error:", e);
          }
        } else {
          console.warn(
            "[forgot-password] email not configured — set GMAIL_USER and GMAIL_APP_PASSWORD in .env"
          );
        }
      }
    }

    // SECURITY: never leak the reset token in production.
    // Only expose it in development, and even there only when
    // DEV_SHOW_RESET_LINK is not explicitly "false".
    const isProd = process.env.NODE_ENV === "production";
    const showLink =
      !isProd && process.env.DEV_SHOW_RESET_LINK !== "false";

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
