/**
 * One-time migration: convert negative opening balances into
 * customer/supplier unallocatedCredit, then delete the negative rows.
 *
 * Safe to re-run — a negative opening balance that was already migrated
 * will have been deleted, so the script becomes a no-op.
 *
 * Usage:
 *   npx tsx scripts/migrate-negative-openings-to-credit.ts
 */

import { PrismaClient, Prisma } from "@prisma/client";

const prisma = new PrismaClient();

async function migrateCustomerNegatives() {
  console.log("── Customer opening balances ──");
  const negatives = await prisma.customerOpeningBalance.findMany({
    where: { amount: { lt: 0 } },
    select: { id: true, customerId: true, amount: true },
  });

  if (negatives.length === 0) {
    console.log("  (none)");
    return 0;
  }

  // Group by customer so we do one update per customer
  const byCustomer = new Map<string, { total: number; ids: string[] }>();
  for (const n of negatives) {
    const key = n.customerId;
    if (!byCustomer.has(key)) byCustomer.set(key, { total: 0, ids: [] });
    const g = byCustomer.get(key)!;
    g.total += Math.abs(Number(n.amount));
    g.ids.push(n.id);
  }

  let migrated = 0;
  for (const [customerId, group] of byCustomer.entries()) {
    await prisma.$transaction(async (tx) => {
      // Add to unallocatedCredit
      await tx.customer.update({
        where: { id: customerId },
        data: {
          unallocatedCredit: { increment: new Prisma.Decimal(group.total) },
        },
      });
      // Delete the negative opening balance rows (cascade removes any allocations)
      await tx.customerOpeningBalance.deleteMany({
        where: { id: { in: group.ids } },
      });
    });
    const cust = await prisma.customer.findUnique({
      where: { id: customerId },
      select: { name: true, unallocatedCredit: true },
    });
    console.log(
      `  ✓ ${cust?.name ?? customerId}: +₦${group.total.toLocaleString()} credit (${group.ids.length} rows removed). New credit: ₦${Number(cust?.unallocatedCredit ?? 0).toLocaleString()}`
    );
    migrated += group.ids.length;
  }

  return migrated;
}

async function migrateSupplierNegatives() {
  console.log("\n── Supplier opening balances ──");
  const negatives = await prisma.supplierOpeningBalance.findMany({
    where: { amount: { lt: 0 } },
    select: { id: true, supplierId: true, amount: true },
  });

  if (negatives.length === 0) {
    console.log("  (none)");
    return 0;
  }

  const bySupplier = new Map<string, { total: number; ids: string[] }>();
  for (const n of negatives) {
    const key = n.supplierId;
    if (!bySupplier.has(key)) bySupplier.set(key, { total: 0, ids: [] });
    const g = bySupplier.get(key)!;
    g.total += Math.abs(Number(n.amount));
    g.ids.push(n.id);
  }

  let migrated = 0;
  for (const [supplierId, group] of bySupplier.entries()) {
    await prisma.$transaction(async (tx) => {
      await tx.supplier.update({
        where: { id: supplierId },
        data: {
          unallocatedCredit: { increment: new Prisma.Decimal(group.total) },
        },
      });
      await tx.supplierOpeningBalance.deleteMany({
        where: { id: { in: group.ids } },
      });
    });
    const supp = await prisma.supplier.findUnique({
      where: { id: supplierId },
      select: { name: true, unallocatedCredit: true },
    });
    console.log(
      `  ✓ ${supp?.name ?? supplierId}: +₦${group.total.toLocaleString()} credit (${group.ids.length} rows removed). New credit: ₦${Number(supp?.unallocatedCredit ?? 0).toLocaleString()}`
    );
    migrated += group.ids.length;
  }

  return migrated;
}

async function main() {
  console.log("Migrating negative opening balances → unallocatedCredit\n");
  const custCount = await migrateCustomerNegatives();
  const suppCount = await migrateSupplierNegatives();
  console.log(`\nDone. ${custCount} customer row(s) + ${suppCount} supplier row(s) removed.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
