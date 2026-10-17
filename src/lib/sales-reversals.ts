import { Prisma } from "@prisma/client";
import { postStockMovement } from "@/lib/inventory";
import { round2, dec } from "@/lib/money";

export class ReversalError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

export type ReverseSaleParams = {
  businessId: string;
  saleId: string;
  userId: string;
  reason: string;
  idempotencyKey: string;
};

export type ReverseSaleResult = {
  reversalId: string;
  reversalNumber: string;
  totalReversed: number;
  paidReversed: number;
  creditIssued: number;
  idempotentReplay: boolean;
};

/**
 * Reverse a finalized sale:
 *   - Returns every sold quantity to stock (as a "reversal" movement)
 *   - Marks the sale status as "reversed"
 *   - Any customer credit balance on the sale becomes a customer credit note
 *   - Records a SalesReversal audit row
 *
 * Restrictions:
 *   - Sale must be finalized
 *   - Sale must not already be reversed
 *   - Sale must not have customer returns already processed against it
 */
export async function reverseSale(
  tx: Prisma.TransactionClient,
  params: ReverseSaleParams
): Promise<ReverseSaleResult> {
  const { businessId, saleId, userId, reason, idempotencyKey } = params;

  if (!reason || reason.trim().length < 3) {
    throw new ReversalError("A reason of at least 3 characters is required");
  }

  // ── Idempotency ──
  const inserted = await tx.$executeRaw`
    INSERT INTO "idempotency_keys" ("key", "scope", "userId", "createdAt")
    VALUES (${idempotencyKey}, 'sale_reverse', ${userId}, NOW())
    ON CONFLICT ("key") DO NOTHING
  `;
  if (inserted === 0) {
    const existing = await tx.idempotencyKey.findUnique({
      where: { key: idempotencyKey },
    });
    if (existing?.resultRef) {
      const r = await tx.salesReversal.findUniqueOrThrow({
        where: { id: existing.resultRef },
      });
      return {
        reversalId: r.id,
        reversalNumber: r.reversalNumber,
        totalReversed: Number(r.totalReversed),
        paidReversed: Number(r.paidReversed),
        creditIssued: Number(r.creditIssued),
        idempotentReplay: true,
      };
    }
    throw new ReversalError("Duplicate request in progress", 409);
  }

  // ── Load sale ──
  const sale = await tx.sale.findFirst({
    where: { id: saleId, businessId },
    include: {
      lines: true,
      payments: true,
      customer: { select: { id: true, name: true } },
    },
  });
  if (!sale) throw new ReversalError("Sale not found", 404);

  // Order-linked sales must be reversed via the return flow, not here.
  // (Order state, linked POs, deliveries, and payments are all coupled to the sale.)
  if (sale.orderId) {
    throw new ReversalError(
      "Cannot reverse a sale that is linked to a wholesale order. Use the Return flow instead to credit the customer for returned goods.",
      409
    );
  }

  if (sale.status === "reversed") {
    throw new ReversalError("Sale is already reversed");
  }
  if (sale.status !== "finalized") {
    throw new ReversalError(`Cannot reverse a sale in status "${sale.status}"`);
  }

  // ── Check for existing customer returns ──
  const existingReturns = await tx.return.count({
    where: { saleId, status: "completed" },
  });
  if (existingReturns > 0) {
    throw new ReversalError(
      "This sale has completed customer returns. Reverse those returns first, or use refund/credit-note flows instead."
    );
  }

  // ── Generate reversal number ──
  const seqRows = await tx.$queryRaw<Array<{ salesReversalSeq: number }>>`
    UPDATE "businesses" SET "salesReversalSeq" = "salesReversalSeq" + 1
    WHERE id = ${businessId}
    RETURNING "salesReversalSeq"
  `;
  if (!seqRows.length) throw new ReversalError("Business not found", 500);
  const reversalNumber = `REV-${String(seqRows[0].salesReversalSeq).padStart(6, "0")}`;

  // ── Return stock ──
  for (const line of sale.lines) {
    const qty = Number(line.quantity);
    if (qty <= 0) continue;
    await postStockMovement(tx, {
      businessId,
      locationId: sale.locationId,
      productVariantId: line.productVariantId,
      movementType: "reversal",
      quantityDelta: qty,
      referenceType: "sales_reversal",
      referenceId: sale.id,
      userId,
      notes: `Reversal ${reversalNumber}: ${reason.trim()}`,
    });
  }

  // ── Compute credit for the customer ──
  // Whatever the customer still owed is cancelled.
  // Whatever they paid is issued as a credit note (so they can be refunded
  // or use it against a future purchase).
  const balanceDue = Number(sale.balanceDue);
  const paidTotal = Number(sale.paidTotal);

  let creditIssued = 0;

  if (sale.customer && paidTotal > 0.001) {
    // Issue a credit note for the paid amount — customer can buy again or request refund
    await tx.customerCreditNote.create({
      data: {
        businessId,
        customerId: sale.customer.id,
        amount: dec(paidTotal),
        remaining: dec(paidTotal),
        reason: `Reversal of ${sale.invoiceNumber}: ${reason.trim()}`,
        status: "open",
      },
    });
    creditIssued = paidTotal;
  }

  // ── Mark sale as reversed ──
  await tx.sale.update({
    where: { id: saleId },
    data: {
      status: "reversed",
      balanceDue: dec(0),
    },
  });

  // ── Record the reversal ──
  const reversal = await tx.salesReversal.create({
    data: {
      businessId,
      originalSaleId: saleId,
      reversalNumber,
      reason: reason.trim(),
      totalReversed: dec(Number(sale.total)),
      paidReversed: dec(paidTotal),
      creditIssued: dec(creditIssued),
      createdBy: userId,
    },
  });

  await tx.idempotencyKey.update({
    where: { key: idempotencyKey },
    data: { resultRef: reversal.id },
  });

  return {
    reversalId: reversal.id,
    reversalNumber,
    totalReversed: Number(sale.total),
    paidReversed: paidTotal,
    creditIssued,
    idempotentReplay: false,
  };
}
