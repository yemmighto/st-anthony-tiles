import { Prisma } from "@prisma/client";
import { round2, dec } from "@/lib/money";

/**
 * Recompute an order's totals (subtotal, profit, cashIn, cashOut, etc.)
 * and sync the linked Sale's paidTotal / balanceDue when present.
 *
 * Called after any mutation to an order (line change, PO link, delivery,
 * payment, return) to keep every derived field consistent.
 */
export async function refreshOrderTotals(
  tx: Prisma.TransactionClient,
  orderId: string
) {
  const order = await tx.order.findUniqueOrThrow({
    where: { id: orderId },
    include: {
      lines: true,
      purchaseLinks: true,
      deliveries: true,
      customerPayments: true,
      supplierPayments: true,
      expenses: true,
      sales: { select: { id: true } },
    },
  });

  let sellingSubtotal = 0;
  for (const l of order.lines) {
    sellingSubtotal = round2(sellingSubtotal + Number(l.lineTotal));
  }

  const deliveryBilledToCustomer =
    order.deliveryBillingMode === "separate"
      ? order.deliveries.reduce((s, d) => s + Number(d.deliveryBilledToCustomer), 0)
      : 0;

  const invoiceTotal = round2(sellingSubtotal + deliveryBilledToCustomer);

  let supplierCostTotal = 0;
  for (const link of order.purchaseLinks) {
    supplierCostTotal = round2(
      supplierCostTotal + Number(link.costPerUnit) * Number(link.quantityLinked)
    );
  }

  const deliveryCostPaidByUs = order.deliveries.reduce(
    (s, d) => s + Number(d.deliveryCostPaidByUs),
    0
  );

  const otherExpensesTotal = order.expenses
    .filter((e) => e.status === "approved")
    .reduce((s, e) => s + Number(e.amount), 0);

  const grossProfit = round2(
    invoiceTotal - supplierCostTotal - deliveryCostPaidByUs - otherExpensesTotal
  );

  const cashIn = order.customerPayments.reduce((s, p) => s + Number(p.amount), 0);
  const supplierOut = order.supplierPayments.reduce((s, p) => s + Number(p.amount), 0);
  const cashOut = round2(supplierOut + deliveryCostPaidByUs + otherExpensesTotal);

  await tx.order.update({
    where: { id: orderId },
    data: {
      sellingSubtotal: dec(sellingSubtotal),
      deliveryBilledToCustomer: dec(deliveryBilledToCustomer),
      invoiceTotal: dec(invoiceTotal),
      supplierCostTotal: dec(supplierCostTotal),
      deliveryCostPaidByUs: dec(deliveryCostPaidByUs),
      otherExpensesTotal: dec(otherExpensesTotal),
      grossProfit: dec(grossProfit),
      cashIn: dec(cashIn),
      cashOut: dec(cashOut),
    },
  });

  // Sync linked Sale (if any) so paidTotal / balanceDue stay in step
  // Balance due = total - paidTotal - sum(completed_returns.appliedToSale)
  for (const sale of order.sales) {
    const saleTotalAgg = await tx.sale.findUnique({
      where: { id: sale.id },
      select: { total: true },
    });
    const saleReturnsAgg = await tx.return.aggregate({
      where: { saleId: sale.id, status: "completed" },
      _sum: { appliedToSale: true },
    });
    const returnsApplied = Number(saleReturnsAgg._sum.appliedToSale ?? 0);
    const saleTotal = Number(saleTotalAgg?.total ?? 0);

    await tx.sale.update({
      where: { id: sale.id },
      data: {
        paidTotal: dec(cashIn),
        balanceDue: dec(
          Math.max(0, round2(saleTotal - cashIn - returnsApplied))
        ),
      },
    });
  }
}
