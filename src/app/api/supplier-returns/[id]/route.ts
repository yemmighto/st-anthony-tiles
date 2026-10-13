import { NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { getAuthContext, requirePermission } from "@/lib/rbac";
import { ok, fail, handleError } from "@/lib/api";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "purchase.view");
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
            goodsReceiptLine: {
              select: { id: true, acceptedQty: true },
            },
          },
        },
      },
    });
    if (!r) return fail("Supplier return not found", 404);

    return ok({
      id: r.id,
      reference: r.reference,
      status: r.status,
      reason: r.reason,
      notes: r.notes,
      totalCredit: Number(r.totalCredit),
      appliedToReceipt: Number(r.appliedToReceipt),
      creditNoteAmount: Number(r.creditNoteAmount),
      createdAt: r.createdAt,
      completedAt: r.completedAt,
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
        goodsReceiptLineId: l.goodsReceiptLineId,
        notes: l.notes,
      })),
    });
  } catch (e) {
    return handleError(e);
  }
}
