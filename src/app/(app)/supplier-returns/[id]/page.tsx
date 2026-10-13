import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requirePagePermission } from "@/lib/rbac-server";
import SupplierReturnDetailClient from "./supplier-return-detail-client";

export default async function SupplierReturnDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const ctx = await requirePagePermission("purchase.view");
  const { id } = await params;

  const r = await prisma.supplierReturn.findFirst({
    where: { id, businessId: ctx.session.businessId },
    include: {
      supplier: { select: { id: true, name: true, phone: true, email: true } },
      goodsReceipt: {
        select: {
          id: true,
          receiptNumber: true,
          totalAmount: true,
          paidTotal: true,
          balanceDue: true,
        },
      },
      location: { select: { id: true, name: true, code: true } },
      createdByUser: { select: { name: true } },
      completedByUser: { select: { name: true } },
      creditNote: true,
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
    },
  });
  if (!r) notFound();
  if (!ctx.locationIds.includes(r.locationId)) notFound();

  const canComplete =
    r.status === "draft" && ctx.permissions.has("returns.process");

  return (
    <SupplierReturnDetailClient
      canComplete={canComplete}
      ret={{
        id: r.id,
        reference: r.reference,
        status: r.status,
        reason: r.reason,
        notes: r.notes,
        totalCredit: Number(r.totalCredit),
        appliedToReceipt: Number(r.appliedToReceipt),
        creditNoteAmount: Number(r.creditNoteAmount),
        createdAt: r.createdAt.toISOString(),
        completedAt: r.completedAt?.toISOString() ?? null,
        supplier: r.supplier,
        goodsReceipt: {
          id: r.goodsReceipt.id,
          receiptNumber: r.goodsReceipt.receiptNumber,
          totalAmount: Number(r.goodsReceipt.totalAmount),
          paidTotal: Number(r.goodsReceipt.paidTotal),
          balanceDue: Number(r.goodsReceipt.balanceDue),
        },
        location: {
          id: r.location.id,
          name: r.location.name,
          code: r.location.code,
        },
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
          unitCost: Number(l.unitCost),
          lineCredit: Number(l.lineCredit),
          notes: l.notes,
        })),
      }}
    />
  );
}
