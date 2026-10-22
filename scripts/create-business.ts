/**
 * Interactive CLI to create a new business tenant.
 *
 * Usage:
 *   npx tsx scripts/create-business.ts
 *
 * What it does (all in one transaction):
 *   1. Creates the Business record
 *   2. Creates 8 default roles (Owner, Ops Manager, Branch Manager, etc.)
 *      - Owner gets ALL permissions from the DB dynamically
 *      - Other roles get their default permission list
 *   3. Creates the first branch (Head Office)
 *   4. Creates the Owner user with a hashed password
 *   5. Assigns Owner role + grants access to the first branch
 *
 * If any step fails, the entire transaction rolls back — nothing is created.
 */

import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import * as readline from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";

const prisma = new PrismaClient();

// Inline role definitions. Owner's permissions are assigned dynamically
// (all permissions from the DB) so new permissions are automatically covered.
const DEFAULT_ROLES: { name: string; description: string; permissions: string[] }[] = [
  { name: "Owner", description: "Full access to everything", permissions: [] },
  {
    name: "Operations Manager",
    description: "Manage stock, transfers, sales and operations",
    permissions: [
      "branches.view", "products.view", "products.manage", "price.view", "price.edit",
      "sales.view", "sales.create", "sales.reverse", "credit.sale", "payment.receive",
      "inventory.view", "inventory.adjust", "stock.count",
      "transfer.dispatch", "transfer.receive",
      "purchase.view", "purchase.create", "purchase.approve",
      "returns.process",
      "reports.view", "reports.profit.view", "reports.export", "audit.view",
      "expenses.view", "expenses.create", "expenses.approve",
      "shift.open", "shift.close", "shift.view", "shift.review",
      "customer.opening_balance.manage", "supplier.opening_balance.manage",
      "orders.view", "orders.create", "orders.edit", "orders.link_purchase",
      "orders.record_delivery", "orders.invoice", "orders.close",
    ],
  },
  {
    name: "Branch Manager",
    description: "Manage an assigned branch",
    permissions: [
      "products.view", "price.view", "discount.give",
      "sales.view", "sales.create", "sales.void", "credit.sale", "payment.receive",
      "inventory.view", "inventory.adjust", "stock.count",
      "transfer.dispatch", "transfer.receive",
      "purchase.view", "purchase.create",
      "returns.process", "refunds.process",
      "reports.view", "reports.export",
      "expenses.view", "expenses.create",
      "shift.open", "shift.close", "shift.view", "shift.review",
      "orders.view",
    ],
  },
  {
    name: "Cashier",
    description: "Create sales, accept payments",
    permissions: [
      "products.view", "sales.create", "sales.view", "payment.receive", "inventory.view",
    ],
  },
  {
    name: "Storekeeper",
    description: "Receive goods, count stock, prepare transfers",
    permissions: [
      "products.view", "inventory.view", "stock.count",
      "transfer.dispatch", "transfer.receive",
      "purchase.view", "purchase.create",
    ],
  },
  {
    name: "Distributor Manager",
    description: "Manage wholesale operations",
    permissions: [
      "products.view", "price.view", "price.edit",
      "sales.view", "sales.create", "credit.sale", "payment.receive",
      "inventory.view",
      "reports.view", "reports.profit.view", "reports.export",
      "orders.view", "orders.create", "orders.edit", "orders.link_purchase",
      "orders.record_delivery", "orders.invoice", "orders.close",
    ],
  },
  {
    name: "Accountant",
    description: "View financial reports and audit history",
    permissions: [
      "reports.view", "reports.profit.view", "reports.export", "audit.view", "price.view",
      "customer.opening_balance.manage", "supplier.opening_balance.manage",
      "orders.view",
    ],
  },
  {
    name: "Read-only",
    description: "View-only access",
    permissions: ["products.view", "sales.view", "inventory.view", "reports.view"],
  },
];

function validateEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

async function prompt(
  rl: readline.Interface,
  label: string,
  defaultValue?: string
): Promise<string> {
  const suffix = defaultValue ? ` [${defaultValue}]` : "";
  const answer = await rl.question(`${label}${suffix}: `);
  return answer.trim() || defaultValue || "";
}

async function main() {
  const rl = readline.createInterface({ input, output });

  console.log("\n═══════════════════════════════════════════════════");
  console.log("  CREATE NEW BUSINESS");
  console.log("═══════════════════════════════════════════════════\n");

  const businessName = await prompt(rl, "Business name");
  if (businessName.length < 2) {
    console.error("✗ Business name must be at least 2 characters");
    rl.close();
    process.exit(1);
  }

  const currency = await prompt(rl, "Currency (3-letter code)", "NGN");
  const timezone = await prompt(rl, "Timezone", "Africa/Lagos");

  console.log("");
  const ownerName = await prompt(rl, "Owner's full name");
  if (ownerName.length < 2) {
    console.error("✗ Owner name must be at least 2 characters");
    rl.close();
    process.exit(1);
  }

  const ownerEmail = (await prompt(rl, "Owner's email")).toLowerCase();
  if (!validateEmail(ownerEmail)) {
    console.error("✗ Invalid email format");
    rl.close();
    process.exit(1);
  }

  const ownerPassword = await prompt(rl, "Owner's password (min 8 chars)");
  if (ownerPassword.length < 8) {
    console.error("✗ Password must be at least 8 characters");
    rl.close();
    process.exit(1);
  }

  const passwordConfirm = await prompt(rl, "Confirm password");
  if (ownerPassword !== passwordConfirm) {
    console.error("✗ Passwords do not match");
    rl.close();
    process.exit(1);
  }

  console.log("");
  const branchName = await prompt(rl, "First branch name", "Head Office");
  const branchCode = (await prompt(rl, "First branch code", "HQ")).toUpperCase();
  if (!/^[A-Z0-9-]+$/.test(branchCode)) {
    console.error("✗ Branch code must be uppercase letters, digits, or dashes");
    rl.close();
    process.exit(1);
  }

  // Summary + confirm
  console.log("\n───────────────────────────────────────────────────");
  console.log("  SUMMARY");
  console.log("───────────────────────────────────────────────────");
  console.log(`  Business:     ${businessName}`);
  console.log(`  Currency:     ${currency}`);
  console.log(`  Timezone:     ${timezone}`);
  console.log("");
  console.log(`  Owner name:   ${ownerName}`);
  console.log(`  Owner email:  ${ownerEmail}`);
  console.log(`  Password:     ${"*".repeat(ownerPassword.length)} (${ownerPassword.length} chars)`);
  console.log("");
  console.log(`  First branch: ${branchName} (${branchCode})`);
  console.log("───────────────────────────────────────────────────\n");

  const confirm = (await prompt(rl, "Create this business? (yes/no)")).toLowerCase();
  if (confirm !== "yes" && confirm !== "y") {
    console.log("\nAborted.");
    rl.close();
    return;
  }
  rl.close();

  // Pre-check: email must not already exist
  const existing = await prisma.user.findUnique({ where: { email: ownerEmail } });
  if (existing) {
    console.error(`\n✗ A user with email "${ownerEmail}" already exists (business ${existing.businessId}).`);
    console.error("  Use a different email for the new business owner.");
    process.exit(1);
  }

  console.log("\nCreating business...");

  const result = await prisma.$transaction(async (tx) => {
    const business = await tx.business.create({
      data: { name: businessName, currency, timezone },
    });

    const roleIds: Record<string, string> = {};
    for (const roleDef of DEFAULT_ROLES) {
      const role = await tx.role.create({
        data: {
          businessId: business.id,
          name: roleDef.name,
          description: roleDef.description,
          isSystem: true,
        },
      });
      roleIds[roleDef.name] = role.id;
    }

    const allPerms = await tx.permission.findMany({ select: { id: true, key: true } });
    const permByKey = new Map(allPerms.map((p) => [p.key, p.id]));

    for (const roleDef of DEFAULT_ROLES) {
      const roleId = roleIds[roleDef.name];
      if (roleDef.name === "Owner") {
        await tx.rolePermission.createMany({
          data: allPerms.map((p) => ({ roleId, permissionId: p.id })),
          skipDuplicates: true,
        });
      } else {
        const links = roleDef.permissions
          .map((k) => permByKey.get(k))
          .filter((id): id is string => Boolean(id))
          .map((permissionId) => ({ roleId, permissionId }));
        if (links.length > 0) {
          await tx.rolePermission.createMany({ data: links, skipDuplicates: true });
        }
      }
    }

    const hq = await tx.location.create({
      data: {
        businessId: business.id,
        name: branchName,
        code: branchCode,
        type: "branch",
        status: "active",
      },
    });

    const passwordHash = await bcrypt.hash(ownerPassword, 12);
    const owner = await tx.user.create({
      data: {
        businessId: business.id,
        name: ownerName,
        email: ownerEmail,
        passwordHash,
        status: "active",
      },
    });

    await tx.userRole.create({
      data: { userId: owner.id, roleId: roleIds["Owner"], locationId: null },
    });

    await tx.userLocationAccess.create({
      data: { userId: owner.id, locationId: hq.id },
    });

    return { business, owner, hq };
  }, { timeout: 60000, maxWait: 15000 });

  console.log("\n═══════════════════════════════════════════════════");
  console.log("  ✓ BUSINESS CREATED SUCCESSFULLY");
  console.log("═══════════════════════════════════════════════════");
  console.log(`  Business:     ${result.business.name}`);
  console.log(`  Business ID:  ${result.business.id}`);
  console.log(`  Owner email:  ${result.owner.email}`);
  console.log(`  Branch:       ${result.hq.name} (${result.hq.code})`);
  console.log("");
  console.log("  Login now:");
  console.log(`    Email:    ${ownerEmail}`);
  console.log(`    Password: (the one you just entered)`);
  console.log("═══════════════════════════════════════════════════\n");
}

main()
  .catch((err) => {
    console.error("\n✗ Error:", err.message || err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
