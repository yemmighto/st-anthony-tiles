import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import * as readline from "readline";

function ask(question: string, hidden = false): Promise<string> {
  return new Promise((resolve) => {
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
      terminal: true,
    });

    if (hidden) {
      const stdin = process.stdin;
      const stdout = process.stdout;
      const onData = (char: Buffer) => {
        const s = char.toString();
        if (s === "\n" || s === "\r" || s === "\u0004") {
          stdin.removeListener("data", onData);
        } else {
          stdout.clearLine(0);
          stdout.cursorTo(0);
          stdout.write(question + "*".repeat(rl.line.length));
        }
      };
      stdin.on("data", onData);
    }

    rl.question(question, (answer) => {
      rl.close();
      console.log();
      resolve(answer);
    });
  });
}

async function main() {
  const rawUrl = process.argv[2];
  if (!rawUrl) {
    console.error("Usage: tsx update-owner.ts <DATABASE_URL>");
    process.exit(1);
  }
  const url = rawUrl.trim();

  // CRITICAL: set env var BEFORE instantiating PrismaClient
  process.env.DATABASE_URL = url;
  const prisma = new PrismaClient({
    datasources: { db: { url } },
  });

  console.log("═══════════════════════════════════════════════");
  console.log("  Update owner account");
  console.log("═══════════════════════════════════════════════");
  console.log("");
  console.log("Connecting to:", url.split("@")[1]?.split("?")[0] ?? "unknown");
  console.log("");

  try {
    const owner = await prisma.user.findFirst({
      where: {
        OR: [
          { email: "owner@example.com" },
          { userRoles: { some: { role: { name: "Owner" } } } },
        ],
      },
      include: { userRoles: { include: { role: true } } },
      orderBy: { createdAt: "asc" },
    });

    if (!owner) {
      console.error("No owner account found.");
      process.exit(1);
    }

    console.log("Current account:");
    console.log("  Email:", owner.email);
    console.log("  Name: ", owner.name);
    console.log("  Roles:", owner.userRoles.map((r) => r.role.name).join(", "));
    console.log("");

    const email = (await ask("New email: ")).trim().toLowerCase();
    const name = (await ask("Full name: ")).trim();
    const password = (await ask("New password (min 8 chars): ", true)).trim();

    if (!email || !email.includes("@")) {
      console.error("Invalid email");
      process.exit(1);
    }
    if (!name || name.length < 2) {
      console.error("Name too short");
      process.exit(1);
    }
    if (password.length < 8) {
      console.error("Password must be at least 8 characters");
      process.exit(1);
    }

    const clash = await prisma.user.findUnique({ where: { email } });
    if (clash && clash.id !== owner.id) {
      console.error("That email is already used by another account");
      process.exit(1);
    }

    const passwordHash = await bcrypt.hash(password, 12);

    const updated = await prisma.user.update({
      where: { id: owner.id },
      data: { email, name, passwordHash },
    });

    console.log("");
    console.log("═══════════════════════════════════════════════");
    console.log("  ✅ Owner account updated");
    console.log("═══════════════════════════════════════════════");
    console.log("");
    console.log("  Email:", updated.email);
    console.log("  Name: ", updated.name);
    console.log("");
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e) => {
  console.error("Error:", e instanceof Error ? e.message : e);
  process.exit(1);
});
