/**
 * One-shot seed: add the two opening-balance permissions and grant them
 * to Owner + Accountant on every business.
 *
 * Safe to re-run — uses upserts.
 */

import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const NEW_PERMISSIONS = [
  {
    key: "customer.opening_balance.manage",
    description: "Record and delete customer opening balances",
    category: "Sales",
  },
  {
    key: "supplier.opening_balance.manage",
    description: "Record and delete supplier opening balances",
    category: "Purchasing",
  },
];

const TARGET_ROLE_NAMES = ["Owner", "Accountant"];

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
    for (const roleName of TARGET_ROLE_NAMES) {
      const role = await prisma.role.findUnique({
        where: { businessId_name: { businessId: b.id, name: roleName } },
        select: { id: true },
      });
      if (!role) {
        console.log(`  (skip) business ${b.id} has no role "${roleName}"`);
        continue;
      }
      for (const permId of Object.values(permissionIds)) {
        await prisma.rolePermission.upsert({
          where: { roleId_permissionId: { roleId: role.id, permissionId: permId } },
          update: {},
          create: { roleId: role.id, permissionId: permId },
        });
      }
      console.log(`  ✓ business ${b.id} role "${roleName}"`);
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
