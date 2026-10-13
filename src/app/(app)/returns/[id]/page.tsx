import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requirePagePermission } from "@/lib/rbac-server";
import ReturnDetailClient from "./return-detail-client";

export default async function ReturnDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const ctx = await requirePagePermission("sales.view");
  const { id } = await params;

  const r = await prisma.return.findFirst({
    where: { id, businessId: ctx.session.businessId },
    include: {
      location: true,
      sale: {
        select: {
          id: true,
          invoiceNumber: true,
          total: true,
          paidTotal: true,
          balanceDue: true,
        },
      },
      customer: { select: { id: true, name: true, phone: true } },
      createdByUser: { select: { name: true } },
      completedByUser: { select: { name: true } },
      lines: {
        include: {
          productVariant: {
            select: {
              sku: true,
              baseUnit: true,
              product: { select: { name: true } },
            },
          },
        },
      },
      creditNote: true,
    },
  });
  if (!r) notFound();

  return (
    <ReturnDetailClient
      canComplete={ctx.permissions.has("returns.process") && r.status === "draft"}
      ret={{
        id: r.id,
        returnNumber: r.returnNumber,
        status: r.status,
        reason: r.reason,
        notes: r.notes,
        totalCredit: Number(r.totalCredit),
        appliedToSale: Number(r.appliedToSale),
        creditedToCustomer: Number(r.creditedToCustomer),
        createdAt: r.createdAt.toISOString(),
        completedAt: r.completedAt?.toISOString() ?? null,
        location: {
          id: r.location.id,
          name: r.location.name,
          code: r.location.code,
        },
        sale: {
          id: r.sale.id,
          invoiceNumber: r.sale.invoiceNumber,
          total: Number(r.sale.total),
          paidTotal: Number(r.sale.paidTotal),
          balanceDue: Number(r.sale.balanceDue),
        },
        customer: r.customer
          ? { id: r.customer.id, name: r.customer.name, phone: r.customer.phone }
          : null,
        createdBy: r.createdByUser.name,
        completedBy: r.completedByUser?.name ?? null,
        creditNote: r.creditNote
          ? {
              amount: Number(r.creditNote.amount),
              remaining: Number(r.creditNote.remaining),
              status: r.creditNote.status,
            }
          : null,
        lines: r.lines.map((l) => ({
          id: l.id,
          productName: l.productVariant.product.name,
          sku: l.productVariant.sku,
          baseUnit: l.productVariant.baseUnit,
          quantity: Number(l.quantity),
          unitPrice: Number(l.unitPrice),
          lineCredit: Number(l.lineCredit),
          condition: l.condition,
          notes: l.notes,
        })),
      }}
    />
  );
}
