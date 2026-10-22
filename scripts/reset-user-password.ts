/**
 * Emergency password reset.
 * Directly updates a user's passwordHash — bypasses email flow.
 *
 * Usage:
 *   NEW_PW='newpassword' DATABASE_URL='<neon-pooler-url>' \
 *     npx tsx scripts/reset-user-password.ts <email>
 *
 * Also invalidates any outstanding password reset tokens for that user.
 */

import { PrismaClient } from "@prisma/client";
import * as pw from "../src/lib/password";

const mod: Record<string, unknown> = pw as unknown as Record<string, unknown>;
const hashFnCandidate =
  (mod.hashPassword as ((p: string) => Promise<string>) | undefined) ||
  (mod.hash as ((p: string) => Promise<string>) | undefined) ||
  (mod.hashUserPassword as ((p: string) => Promise<string>) | undefined);

if (!hashFnCandidate) {
  console.error("ERROR: No hashing function found in src/lib/password.ts");
  console.error("Available exports:", Object.keys(mod).join(", ") || "(none)");
  process.exit(1);
}
const hashFn = hashFnCandidate;

const prisma = new PrismaClient();

async function main() {
  const email = process.argv[2];
  const password = process.env.NEW_PW;

  if (!email) {
    console.error("ERROR: Usage: NEW_PW='<newpassword>' npx tsx scripts/reset-user-password.ts <email>");
    process.exit(1);
  }
  if (!password) {
    console.error("ERROR: NEW_PW env var is required");
    process.exit(1);
  }
  if (password.length < 8) {
    console.error("ERROR: Password must be at least 8 characters");
    process.exit(1);
  }

  const user = await prisma.user.findUnique({
    where: { email: email.trim().toLowerCase() },
    select: {
      id: true,
      email: true,
      status: true,
      business: { select: { name: true } },
    },
  });

  if (!user) {
    console.error("ERROR: User not found:", email);
    process.exit(1);
  }
  if (user.status !== "active") {
    console.error(`ERROR: User status is "${user.status}" — cannot log in until active`);
    process.exit(1);
  }

  const hash = await hashFn(password);

  await prisma.user.update({
    where: { id: user.id },
    data: { passwordHash: hash },
  });

  const tokens = await prisma.passwordResetToken.updateMany({
    where: { userId: user.id, usedAt: null },
    data: { usedAt: new Date() },
  });

  console.log("");
  console.log("SUCCESS: Password reset");
  console.log("  Email:              " + user.email);
  console.log("  Business:           " + user.business.name);
  console.log("  Tokens invalidated: " + tokens.count);
  console.log("");
  console.log("-> Log in on prod with the new password, then change it");
  console.log("   via /admin/settings or your profile page.");
}

main()
  .catch((e) => {
    console.error("ERROR:", e instanceof Error ? e.message : e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
