/**
 * Seeds Services (truck rental) permissions and grants them to
 * Owner + Operations Manager + Accountant across all businesses.
 * Safe to re-run.
 */

import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const NEW_PERMISSIONS = [
  { key: "services.view", description: "View services (trips, trucks, drivers)", category: "Services" },
  { key: "services.trucks.manage", description: "Register and manage trucks", category: "Services" },
  { key: "services.drivers.manage", description: "Register and manage drivers", category: "Services" },
  { key: "services.trip.record", description: "Record a new trip", category: "Services" },
  { key: "services.trip.edit", description: "Edit existing trips", category: "Services" },
  { key: "services.expenses.record", description: "Record truck expenses (tyres, services)", category: "Services" },
  { key: "services.reports.view", description: "View services reports", category: "Services" },
];

const TARGET_ROLES = ["Owner", "Operations Manager", "Accountant"];

async function main() {
  console.log("Upserting services permissions…");
  const permIds: Record<string, string> = {};
  for (const p of NEW_PERMISSIONS) {
    const perm = await prisma.permission.upsert({
      where: { key: p.key },
      update: { description: p.description, category: p.category },
      create: p,
    });
    permIds[p.key] = perm.id;
    console.log(`  ✓ ${p.key}`);
  }

  console.log("\nGranting to roles across all businesses…");
  const businesses = await prisma.business.findMany({ select: { id: true } });
  for (const b of businesses) {
    for (const roleName of TARGET_ROLES) {
      const role = await prisma.role.findUnique({
        where: { businessId_name: { businessId: b.id, name: roleName } },
        select: { id: true },
      });
      if (!role) {
        console.log(`  (skip) business ${b.id.slice(0, 8)} has no role "${roleName}"`);
        continue;
      }
      for (const permKey of NEW_PERMISSIONS.map((p) => p.key)) {
        await prisma.rolePermission.upsert({
          where: { roleId_permissionId: { roleId: role.id, permissionId: permIds[permKey] } },
          update: {},
          create: { roleId: role.id, permissionId: permIds[permKey] },
        });
      }
      console.log(`  ✓ business ${b.id.slice(0, 8)} · ${roleName}`);
    }
  }

  // Also grant to all Owner roles (dynamic — pick up new permissions)
  const owners = await prisma.role.findMany({
    where: { name: "Owner" },
    select: { id: true },
  });
  for (const o of owners) {
    for (const permKey of NEW_PERMISSIONS.map((p) => p.key)) {
      await prisma.rolePermission.upsert({
        where: { roleId_permissionId: { roleId: o.id, permissionId: permIds[permKey] } },
        update: {},
        create: { roleId: o.id, permissionId: permIds[permKey] },
      });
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
