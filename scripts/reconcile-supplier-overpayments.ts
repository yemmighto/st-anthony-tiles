/**
 * One-time reconciliation: for each order where a supplier was paid more
 * than their share of the order's POs, credit the excess to
 * `supplier.unallocatedCredit`.
 *
 * Idempotent: skips any (order, supplier) pair already reconciled via
 * an audit log entry with action="supplier.overpay_reconcile".
 *
 * Run:
 *   npx tsx scripts/reconcile-supplier-overpayments.ts
 *   npx tsx scripts/reconcile-supplier-overpayments.ts --dry-run
 */

import { PrismaClient, Prisma } from "@prisma/client";

const prisma = new PrismaClient();
const DRY_RUN = process.argv.includes("--dry-run");

async function main() {
  console.log(
    `Reconciling supplier overpayments ${DRY_RUN ? "(DRY RUN)" : ""}...\n`
  );

  // Load all orders that have supplier payments and POs
  const orders = await prisma.order.findMany({
    where: {
      supplierPayments: { some: {} },
    },
    include: {
      supplierPayments: {
        select: { id: true, supplierId: true, amount: true },
      },
      purchaseLinks: {
        include: {
          purchaseOrder: { select: { supplierId: true } },
        },
      },
    },
  });

  console.log(`Scanning ${orders.length} order(s) with supplier payments...\n`);

  let reconciled = 0;
  let skipped = 0;
  let totalCredited = 0;

  for (const order of orders) {
    const businessId = order.businessId;

    // Aggregate cost per supplier from linked POs
    const costBySupplier = new Map<string, number>();
    for (const link of order.purchaseLinks) {
      const sid = link.purchaseOrder.supplierId;
      const cost = Number(link.costPerUnit) * Number(link.quantityLinked);
      costBySupplier.set(sid, (costBySupplier.get(sid) ?? 0) + cost);
    }

    // Aggregate payments per supplier
    const paidBySupplier = new Map<string, number>();
    for (const p of order.supplierPayments) {
      paidBySupplier.set(
        p.supplierId,
        (paidBySupplier.get(p.supplierId) ?? 0) + Number(p.amount)
      );
    }

    // Check each supplier for overpayment
    for (const [supplierId, paid] of paidBySupplier.entries()) {
      const cost = costBySupplier.get(supplierId) ?? 0;
      const excess = Math.round((paid - cost) * 100) / 100;
      if (excess < 0.01) continue;

      // Idempotency check via audit log
      const already = await prisma.auditLog.findFirst({
        where: {
          businessId,
          action: "supplier.overpay_reconcile",
          entityType: "Order",
          entityId: order.id,
          afterData: {
            path: ["supplierId"],
            equals: supplierId,
          },
        },
      });

      if (already) {
        console.log(
          `  (skip) ${order.orderNumber} · supplier ${supplierId.slice(0, 8)} — already reconciled`
        );
        skipped++;
        continue;
      }

      const supplier = await prisma.supplier.findUnique({
        where: { id: supplierId },
        select: { name: true, unallocatedCredit: true },
      });

      if (DRY_RUN) {
        console.log(
          `  [DRY] ${order.orderNumber} · ${supplier?.name ?? supplierId.slice(0, 8)} — ` +
          `paid ₦${paid.toLocaleString()} vs cost ₦${cost.toLocaleString()} → ` +
          `credit ₦${excess.toLocaleString()}`
        );
        reconciled++;
        totalCredited += excess;
        continue;
      }

      // Apply reconciliation atomically
      await prisma.$transaction(async (tx) => {
        await tx.supplier.update({
          where: { id: supplierId },
          data: {
            unallocatedCredit: { increment: new Prisma.Decimal(excess) },
          },
        });

        await tx.auditLog.create({
          data: {
            businessId,
            action: "supplier.overpay_reconcile",
            entityType: "Order",
            entityId: order.id,
            afterData: {
              supplierId,
              excess,
              paid,
              cost,
              reconciledAt: new Date().toISOString(),
            },
            reason:
              "Pre-guard supplier overpayment moved to unallocatedCredit",
          },
        });
      });

      const newCredit = Number(supplier?.unallocatedCredit ?? 0) + excess;
      console.log(
        `  ✓ ${order.orderNumber} · ${supplier?.name ?? supplierId.slice(0, 8)} — ` +
        `credited ₦${excess.toLocaleString()} (new balance ₦${newCredit.toLocaleString()})`
      );
      reconciled++;
      totalCredited += excess;
    }
  }

  console.log(
    `\n${DRY_RUN ? "[DRY] " : ""}Done. ` +
    `Reconciled: ${reconciled} · Skipped: ${skipped} · ` +
    `Total credited: ₦${totalCredited.toLocaleString()}`
  );
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
