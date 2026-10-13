import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { verifyPassword } from "@/lib/password";
import { signSession, setSessionCookie, clearSessionCookie } from "@/lib/auth";
import { rateLimit, clientKey, pruneExpired } from "@/lib/rate-limit";
import { writeAudit } from "@/lib/audit";

// Per-IP rate limit: 8 login attempts per minute
const LOGIN_LIMIT = { max: 8, windowMs: 60_000 };

export async function POST(req: NextRequest) {
  try {
    // Opportunistic cleanup
    pruneExpired();

    const rl = rateLimit(clientKey(req, "login"), LOGIN_LIMIT);
    if (!rl.ok) {
      return NextResponse.json(
        {
          error: {
            message: `Too many login attempts. Try again in ${rl.retryAfterSeconds}s.`,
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

    const body = await req.json();
    const email =
      typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body.password === "string" ? body.password : "";

    if (!email || !password) {
      return NextResponse.json(
        { error: { message: "Email and password required" } },
        { status: 400 }
      );
    }

    const user = await prisma.user.findUnique({ where: { email } });

    // Always clear any stale cookie first
    await clearSessionCookie();

    if (!user || user.status !== "active") {
      return NextResponse.json(
        { error: { message: "Invalid credentials" } },
        { status: 401 }
      );
    }

    const valid = await verifyPassword(password, user.passwordHash);
    if (!valid) {
      // Audit failed login (email attempted, no password)
      await writeAudit({
        businessId: user.businessId,
        userId: user.id,
        action: "auth.login_failed",
        entityType: "User",
        entityId: user.id,
        ipAddress: req.headers.get("x-forwarded-for") || null,
        userAgent: req.headers.get("user-agent") || null,
      });

      return NextResponse.json(
        { error: { message: "Invalid credentials" } },
        { status: 401 }
      );
    }

    const token = await signSession({
      userId: user.id,
      businessId: user.businessId,
      email: user.email,
      name: user.name,
    });
    await setSessionCookie(token);

    await prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    await writeAudit({
      businessId: user.businessId,
      userId: user.id,
      action: "auth.login",
      entityType: "User",
      entityId: user.id,
      ipAddress: req.headers.get("x-forwarded-for") || null,
      userAgent: req.headers.get("user-agent") || null,
    });

    return NextResponse.json({
      data: { userId: user.id, name: user.name, email: user.email },
    });
  } catch (err) {
    console.error("login error:", err);
    return NextResponse.json(
      { error: { message: "Login failed" } },
      { status: 500 }
    );
  }
}
