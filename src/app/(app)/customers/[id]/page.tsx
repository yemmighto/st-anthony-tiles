import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requirePagePermission } from "@/lib/rbac-server";
import CustomerDetailClient from "./customer-detail-client";

export default async function CustomerDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requirePagePermission("sales.view");
  const { id } = await params;

  const customer = await prisma.customer.findFirst({
    where: { id, businessId: ctx.session.businessId },
    include: {
      sales: {
        where: { status: "finalized" },
        orderBy: { createdAt: "asc" },
        include: { location: { select: { name: true } } },
      },
      payments: {
        orderBy: { createdAt: "asc" },
        include: {
          receivedByUser: { select: { name: true } },
          allocations: {
            include: { sale: { select: { invoiceNumber: true } } },
          },
        },
      },
    },
  });
  if (!customer) notFound();

  const debt = customer.sales.reduce((s, x) => s + Number(x.balanceDue), 0);

  // Build a combined, date-sorted statement
  type Entry = {
    date: string;
    type: "sale" | "payment";
    ref: string;
    description: string;
    debit: number;
    credit: number;
  };

  const entries: Entry[] = [
    ...customer.sales.map((s) => ({
      date: s.createdAt.toISOString(),
      type: "sale" as const,
      ref: s.invoiceNumber,
      description: `Sale at ${s.location.name}`,
      debit: Number(s.total),
      credit: 0,
    })),
    ...customer.payments.map((p) => ({
      date: p.createdAt.toISOString(),
      type: "payment" as const,
      ref: p.method + (p.reference ? ` · ${p.reference}` : ""),
      description: p.allocations.length
        ? `Allocated to ${p.allocations.map((a) => a.sale.invoiceNumber).join(", ")}`
        : `Received by ${p.receivedByUser.name}`,
      debit: 0,
      credit: Number(p.amount),
    })),
  ].sort((a, b) => a.date.localeCompare(b.date));

  let balance = 0;
  const statement = entries.map((e) => {
    balance = balance + e.debit - e.credit;
    return { ...e, balance };
  });

  return (
    <CustomerDetailClient
      customer={{
        id: customer.id,
        name: customer.name,
        phone: customer.phone,
        email: customer.email,
        address: customer.address,
        creditLimit: customer.creditLimit ? Number(customer.creditLimit) : null,
        currentDebt: debt,
      }}
      sales={customer.sales.map((s) => ({
        id: s.id,
        invoiceNumber: s.invoiceNumber,
        date: s.createdAt.toISOString(),
        total: Number(s.total),
        paidTotal: Number(s.paidTotal),
        balanceDue: Number(s.balanceDue),
      }))}
      statement={statement}
      canReceivePayment={ctx.permissions.has("payment.receive")}
    />
  );
}
