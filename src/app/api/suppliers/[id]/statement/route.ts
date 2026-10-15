import { NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { getAuthContext } from "@/lib/rbac";
import { ok, fail, handleError } from "@/lib/api";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await getAuthContext();
    if (!ctx) return fail("Unauthorized", 401);
    const { id } = await params;

    const supplier = await prisma.supplier.findFirst({
      where: { id, businessId: ctx.session.businessId },
    });
    if (!supplier) return fail("Supplier not found", 404);

    const [receipts, payments] = await Promise.all([
      prisma.goodsReceipt.findMany({
        where: { supplierId: id, businessId: ctx.session.businessId, status: "confirmed" },
        include: { purchaseOrder: { select: { orderNumber: true } }, location: { select: { name: true } } },
        orderBy: { confirmedAt: "asc" },
      }),
      prisma.supplierPayment.findMany({
        where: { supplierId: id, businessId: ctx.session.businessId },
        include: {
          paidByUser: { select: { name: true } },
          allocations: {
            include: {
              goodsReceipt: { select: { receiptNumber: true } },
              openingBalance: { select: { id: true, notes: true } },
            },
          },
        },
        orderBy: { createdAt: "asc" },
      }),
    ]);

    return ok({
      supplier: {
        id: supplier.id,
        name: supplier.name,
        phone: supplier.phone,
        email: supplier.email,
        contactPerson: supplier.contactPerson,
        paymentTerms: supplier.paymentTerms,
      },
      receipts: receipts.map((r) => ({
        id: r.id,
        receiptNumber: r.receiptNumber,
        date: r.confirmedAt,
        location: r.location.name,
        poNumber: r.purchaseOrder.orderNumber,
        totalAmount: Number(r.totalAmount),
        paidTotal: Number(r.paidTotal),
        balanceDue: Number(r.balanceDue),
      })),
      payments: payments.map((p) => ({
        id: p.id,
        date: p.createdAt,
        amount: Number(p.amount),
        method: p.method,
        reference: p.reference,
        receivedBy: p.paidByUser.name,
        allocations: p.allocations.map((a) => ({
          kind: a.goodsReceiptId ? "goods_receipt" : "opening_balance",
          id: a.goodsReceiptId ?? a.openingBalanceId!,
          receiptNumber: a.goodsReceipt?.receiptNumber ?? null,
          label: a.goodsReceipt
            ? a.goodsReceipt.receiptNumber
            : `Opening balance${a.openingBalance?.notes ? ` — ${a.openingBalance.notes}` : ""}`,
          amount: Number(a.amountAllocated),
        })),
      })),
    });
  } catch (e) {
    return handleError(e);
  }
}
