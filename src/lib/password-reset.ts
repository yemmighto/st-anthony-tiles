import crypto from "crypto";
import { PrismaClient } from "@prisma/client";

/**
 * Creates a password reset token for a user (by email).
 * Token expires in 1 hour. Multiple tokens are allowed per user
 * — the newest unused one wins.
 *
 * Returns the plaintext token so the caller can deliver it
 * (email or dev-log). The DB only stores the token itself for
 * the MVP; a hash-in-DB variant can be added later.
 */
export async function createPasswordResetToken(
  prisma: PrismaClient,
  email: string,
  baseUrl: string
): Promise<{ token: string; expiresAt: Date; userId: string; resetUrl: string } | null> {
  const user = await prisma.user.findUnique({
    where: { email: email.trim().toLowerCase() },
  });
  if (!user || user.status !== "active") return null;

  // Invalidate any previous tokens for this user
  await prisma.passwordResetToken.deleteMany({
    where: { userId: user.id, usedAt: null },
  });

  const token = crypto.randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + 60 * 60 * 1000); // 1 hour

  await prisma.passwordResetToken.create({
    data: {
      businessId: user.businessId,
      userId: user.id,
      token,
      expiresAt,
    },
  });

  const resetUrl = `${baseUrl}/reset-password?token=${token}`;
  return { token, expiresAt, userId: user.id, resetUrl };
}

/**
 * Verifies a token and returns the associated user, or null if invalid.
 */
export async function validateResetToken(
  prisma: PrismaClient,
  token: string
) {
  const row = await prisma.passwordResetToken.findUnique({
    where: { token },
    include: { user: { select: { id: true, email: true, status: true } } },
  });
  if (!row) return null;
  if (row.usedAt) return null;
  if (row.expiresAt < new Date()) return null;
  if (row.user.status !== "active") return null;
  return row;
}

/**
 * Consumes the token and updates the password hash.
 * Returns true on success.
 */
export async function consumeResetToken(
  prisma: PrismaClient,
  token: string,
  newPasswordHash: string
) {
  const row = await validateResetToken(prisma, token);
  if (!row) return false;

  await prisma.$transaction([
    prisma.user.update({
      where: { id: row.user.id },
      data: { passwordHash: newPasswordHash },
    }),
    prisma.passwordResetToken.update({
      where: { id: row.id },
      data: { usedAt: new Date() },
    }),
  ]);

  return true;
}
