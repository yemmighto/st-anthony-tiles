import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requirePagePermission } from "@/lib/rbac-server";
import SupplierDetailClient from "./supplier-detail-client";

export default async function SupplierDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requirePagePermission("purchase.view");
  const { id } = await params;

  const supplier = await prisma.supplier.findFirst({
    where: { id, businessId: ctx.session.businessId },
    include: {
      goodsReceipts: {
        where: { status: "confirmed" },
        orderBy: { confirmedAt: "asc" },
        include: { location: { select: { name: true } }, purchaseOrder: { select: { orderNumber: true } } },
      },
      openingBalances: {
        select: {
          amount: true,
          paymentAllocations: { select: { amountAllocated: true } },
        },
      },
      creditNotes: {
        where: { status: "open" },
        select: { remaining: true },
      },
      supplierPayments: {
        orderBy: { createdAt: "asc" },
        include: {
          paidByUser: { select: { name: true } },
          allocations: {
            include: {
              goodsReceipt: { select: { receiptNumber: true } },
              openingBalance: { select: { id: true, notes: true } },
            },
          },
        },
      },
    },
  });
  if (!supplier) notFound();

  const receiptsBalance = supplier.goodsReceipts.reduce((s, r) => s + Number(r.balanceDue), 0);
  const openingBalance = supplier.openingBalances.reduce((s, r) => {
    const allocated = r.paymentAllocations.reduce((a, p) => a + Number(p.amountAllocated), 0);
    return s + Number(r.amount) - allocated;
  }, 0);
  const creditsSum = supplier.creditNotes.reduce((s, r) => s + Number(r.remaining), 0);
  const unallocated = Number(supplier.unallocatedCredit ?? 0);
  const balance = Math.round((openingBalance + receiptsBalance - creditsSum - unallocated) * 100) / 100;
  // Total unpaid payables BEFORE subtracting credits — this is what applySupplierCredit targets
  const outstandingDebt = Math.round((openingBalance + receiptsBalance) * 100) / 100;

  type Entry = {
    date: string;
    type: "receipt" | "payment";
    ref: string;
    description: string;
    debit: number;
    credit: number;
  };

  const entries: Entry[] = [
    ...supplier.goodsReceipts.map((r) => ({
      date: (r.confirmedAt ?? r.receivedAt).toISOString(),
      type: "receipt" as const,
      ref: r.receiptNumber,
      description: `Goods received at ${r.location.name} · ${r.purchaseOrder.orderNumber}`,
      debit: 0,
      credit: Number(r.totalAmount),
    })),
    ...supplier.supplierPayments.map((p) => ({
      date: p.createdAt.toISOString(),
      type: "payment" as const,
      ref: p.method + (p.reference ? ` · ${p.reference}` : ""),
      description: p.allocations.length
        ? `Allocated to ${p.allocations
            .map((a) =>
              a.goodsReceipt
                ? a.goodsReceipt.receiptNumber
                : a.openingBalance
                ? `Opening balance${a.openingBalance.notes ? ` — ${a.openingBalance.notes}` : ""}`
                : "Unknown"
            )
            .join(", ")}`
        : `Paid by ${p.paidByUser.name}`,
      debit: Number(p.amount),
      credit: 0,
    })),
  ].sort((a, b) => a.date.localeCompare(b.date));

  // Supplier balance: credit = we owe them more; debit = we paid
  // Running: starts at 0, credit increases, debit decreases
  let running = 0;
  const statement = entries.map((e) => {
    running = running + e.credit - e.debit;
    return { ...e, balance: running };
  });

  return (
    <SupplierDetailClient
      supplier={{
        id: supplier.id,
        name: supplier.name,
        contactPerson: supplier.contactPerson,
        phone: supplier.phone,
        email: supplier.email,
        address: supplier.address,
        paymentTerms: supplier.paymentTerms,
        currentBalance: balance,
        unallocatedCredit: Number(supplier.unallocatedCredit ?? 0),
        outstandingDebt,
      }}
      statement={statement}
      canPay={ctx.permissions.has("purchase.approve")}
      canManageOpeningBalance={ctx.permissions.has("supplier.opening_balance.manage")}
    />
  );
}
