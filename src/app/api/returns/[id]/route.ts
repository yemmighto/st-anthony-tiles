import { NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { getAuthContext, requirePermission } from "@/lib/rbac";
import { ok, fail, handleError } from "@/lib/api";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "sales.view");
    const { id } = await params;

    const ret = await prisma.return.findFirst({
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
            createdAt: true,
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
            saleLine: { select: { id: true, quantity: true } },
          },
        },
        creditNote: true,
      },
    });
    if (!ret) return fail("Return not found", 404);

    return ok({
      id: ret.id,
      returnNumber: ret.returnNumber,
      status: ret.status,
      reason: ret.reason,
      notes: ret.notes,
      totalCredit: Number(ret.totalCredit),
      appliedToSale: Number(ret.appliedToSale),
      creditedToCustomer: Number(ret.creditedToCustomer),
      createdAt: ret.createdAt,
      completedAt: ret.completedAt,
      location: { id: ret.location.id, name: ret.location.name, code: ret.location.code },
      sale: {
        id: ret.sale.id,
        invoiceNumber: ret.sale.invoiceNumber,
        total: Number(ret.sale.total),
        paidTotal: Number(ret.sale.paidTotal),
        balanceDue: Number(ret.sale.balanceDue),
      },
      customer: ret.customer,
      createdBy: ret.createdByUser.name,
      completedBy: ret.completedByUser?.name ?? null,
      creditNote: ret.creditNote
        ? {
            amount: Number(ret.creditNote.amount),
            remaining: Number(ret.creditNote.remaining),
            status: ret.creditNote.status,
          }
        : null,
      lines: ret.lines.map((l) => ({
        id: l.id,
        variantId: l.productVariantId,
        productName: l.productVariant.product.name,
        sku: l.productVariant.sku,
        baseUnit: l.productVariant.baseUnit,
        saleLineId: l.saleLineId,
        quantity: Number(l.quantity),
        unitPrice: Number(l.unitPrice),
        lineCredit: Number(l.lineCredit),
        condition: l.condition,
        notes: l.notes,
      })),
    });
  } catch (e) {
    return handleError(e);
  }
}
