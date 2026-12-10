import { NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { getAuthContext, requirePermission } from "@/lib/rbac";
import { ok, fail, handleError } from "@/lib/api";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "sales.view");
    const { id } = await params;

    const sale = await prisma.sale.findFirst({
      where: { id, businessId: ctx.session.businessId },
      include: {
        location: true,
        cashier: { select: { id: true, name: true, email: true } },
        customer: true,
        lines: {
          include: {
            productVariant: {
              select: {
                sku: true, baseUnit: true,
                piecesPerCarton: true,
                product: { select: { name: true } },
              },
            },
            returnLines: {
              where: { returnRecord: { status: "completed" } },
              select: { quantity: true },
            },
          },
        },
        payments: true,
      },
    });
    if (!sale) return fail("Sale not found", 404);

    return ok({
      id: sale.id,
      invoiceNumber: sale.invoiceNumber,
      status: sale.status,
      createdAt: sale.createdAt,
      location: {
        id: sale.location.id,
        name: sale.location.name,
        code: sale.location.code,
        address: sale.location.address,
      },
      cashier: sale.cashier,
      customer: sale.customer,
      subtotal: Number(sale.subtotal),
      discountTotal: Number(sale.discountTotal),
      taxTotal: Number(sale.taxTotal),
      total: Number(sale.total),
      paidTotal: Number(sale.paidTotal),
      balanceDue: Number(sale.balanceDue),
      notes: sale.notes,
      lines: sale.lines.map((l) => ({
        id: l.id,
        productName: l.productVariant.product.name,
        sku: l.productVariant.sku,
        baseUnit: l.productVariant.baseUnit,
        quantity: Number(l.quantity),
        unitPrice: Number(l.unitPrice),
        discount: Number(l.discount),
        lineTotal: Number(l.lineTotal),
        piecesPerCarton: l.productVariant.piecesPerCarton,
        piecesPerCartonSnap: l.piecesPerCartonSnap,
        alreadyReturned: l.returnLines.reduce(
          (s, r) => s + Number(r.quantity),
          0
        ),
      })),
      payments: sale.payments.map((p) => ({
        id: p.id,
        method: p.method,
        amount: Number(p.amount),
        reference: p.reference,
        createdAt: p.createdAt,
      })),
    });
  } catch (e) {
    return handleError(e);
  }
}
