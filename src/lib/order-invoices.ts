import { Prisma } from "@prisma/client";
import { round2, dec } from "@/lib/money";

export class InvoiceError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

export type IssueTaxInvoiceParams = {
  businessId: string;
  orderId: string;
  userId: string;
  locationId: string;
};

export async function issueTaxInvoice(
  tx: Prisma.TransactionClient,
  params: IssueTaxInvoiceParams
): Promise<{ saleId: string; invoiceNumber: string }> {
  const { businessId, orderId, userId, locationId } = params;

  // Load order with everything we need
  const order = await tx.order.findFirst({
    where: { id: orderId, businessId },
    include: {
      lines: true,
      customerPayments: { select: { amount: true } },
      sales: { select: { id: true, invoiceNumber: true } },
    },
  });
  if (!order) throw new InvoiceError("Order not found", 404);
  if (order.sales.length > 0) {
    throw new InvoiceError(
      `Order is already invoiced as ${order.sales[0].invoiceNumber}`,
      409
    );
  }
  if (order.status !== "delivered" && order.status !== "closed") {
    throw new InvoiceError(
      `Cannot invoice an order in status "${order.status}". The order must be delivered first (or already closed without an invoice).`,
      409
    );
  }
  if (order.lines.length === 0) {
    throw new InvoiceError("Order has no lines to invoice", 400);
  }
  if (!order.customerId) {
    throw new InvoiceError("Order has no customer", 400);
  }

  // Validate location belongs to business
  const location = await tx.location.findFirst({
    where: { id: locationId, businessId },
    select: { id: true },
  });
  if (!location) throw new InvoiceError("Location not found", 404);

  // Generate invoice number
  const seqRows = await tx.$queryRaw<Array<{ invoiceSeq: number }>>`
    UPDATE "businesses"
    SET "invoiceSeq" = "invoiceSeq" + 1
    WHERE id = ${businessId}
    RETURNING "invoiceSeq"
  `;
  if (!seqRows.length) throw new InvoiceError("Business not found", 500);
  const invoiceNumber = `INV-${String(seqRows[0].invoiceSeq).padStart(6, "0")}`;

  // Compute paid + balance from existing payments
  const cashIn = round2(
    order.customerPayments.reduce((s, p) => s + Number(p.amount), 0)
  );
  const invoiceTotal = Number(order.invoiceTotal);
  const paidAtInvoice = Math.min(invoiceTotal, cashIn);
  const balanceDue = round2(Math.max(0, invoiceTotal - paidAtInvoice));

  // Create Sale + SaleLines
  const sale = await tx.sale.create({
    data: {
      businessId,
      locationId,
      customerId: order.customerId,
      cashierId: userId,
      orderId: order.id,
      invoiceNumber,
      status: "finalized",
      subtotal: dec(Number(order.sellingSubtotal)),
      discountTotal: dec(0),
      taxTotal: dec(0),
      total: dec(invoiceTotal),
      paidTotal: dec(paidAtInvoice),
      balanceDue: dec(balanceDue),
      notes: order.notes,
      lines: {
        create: order.lines.map((l) => ({
          productVariantId: l.productVariantId,
          quantity: new Prisma.Decimal(l.quantity),
          unitPrice: dec(Number(l.sellingUnitPrice)),
          discount: dec(0),
          lineTotal: dec(Number(l.lineTotal)),
          unitCostSnapshot: l.costUnitPrice
            ? dec(Number(l.costUnitPrice))
            : null,
        })),
      },
    },
    select: { id: true, invoiceNumber: true },
  });

  // Move order to invoiced (only if it was delivered — closed orders stay closed)
  if (order.status === "delivered") {
    await tx.order.update({
      where: { id: order.id },
      data: { status: "invoiced" },
    });
  }

  return { saleId: sale.id, invoiceNumber: sale.invoiceNumber };
}
