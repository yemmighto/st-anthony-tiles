/**
 * One-shot seed: add order-related permissions and grant them to the
 * appropriate default roles on every business.
 *
 * Safe to re-run — uses upserts.
 */

import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const NEW_PERMISSIONS = [
  { key: "orders.view", description: "View wholesale orders", category: "Orders" },
  { key: "orders.create", description: "Take and confirm wholesale orders", category: "Orders" },
  { key: "orders.edit", description: "Edit draft orders and lines", category: "Orders" },
  { key: "orders.link_purchase", description: "Create purchase orders for an order", category: "Orders" },
  { key: "orders.record_delivery", description: "Record delivery events", category: "Orders" },
  { key: "orders.invoice", description: "Generate tax invoices for orders", category: "Orders" },
  { key: "orders.close", description: "Close or cancel orders", category: "Orders" },
];

// Which role gets which order permissions
const ROLE_PERMISSIONS: Record<string, string[]> = {
  Owner: NEW_PERMISSIONS.map((p) => p.key),
  "Distributor Manager": NEW_PERMISSIONS.map((p) => p.key),
  "Operations Manager": [
    "orders.view",
    "orders.create",
    "orders.edit",
    "orders.link_purchase",
    "orders.record_delivery",
    "orders.invoice",
    "orders.close",
  ],
  "Branch Manager": [
    "orders.view",
  ],
  Accountant: [
    "orders.view",
  ],
};

async function main() {
  console.log("Upserting permissions…");
  const permissionIds: Record<string, string> = {};
  for (const p of NEW_PERMISSIONS) {
    const perm = await prisma.permission.upsert({
      where: { key: p.key },
      update: { description: p.description, category: p.category },
      create: p,
    });
    permissionIds[p.key] = perm.id;
    console.log(`  ✓ ${p.key}`);
  }

  console.log("\nGranting to roles…");
  const businesses = await prisma.business.findMany({ select: { id: true } });
  for (const b of businesses) {
    for (const [roleName, permKeys] of Object.entries(ROLE_PERMISSIONS)) {
      const role = await prisma.role.findUnique({
        where: { businessId_name: { businessId: b.id, name: roleName } },
        select: { id: true },
      });
      if (!role) {
        console.log(`  (skip) business ${b.id} has no role "${roleName}"`);
        continue;
      }
      for (const key of permKeys) {
        const permId = permissionIds[key];
        if (!permId) continue;
        await prisma.rolePermission.upsert({
          where: { roleId_permissionId: { roleId: role.id, permissionId: permId } },
          update: {},
          create: { roleId: role.id, permissionId: permId },
        });
      }
      console.log(`  ✓ business ${b.id} role "${roleName}" (${permKeys.length} perms)`);
    }
  }

  console.log("\nDone.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
