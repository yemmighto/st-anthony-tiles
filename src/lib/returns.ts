import { Prisma } from "@prisma/client";
import { postStockMovement } from "@/lib/inventory";
import { refreshOrderTotals } from "@/lib/order-totals";
import { round2, dec } from "@/lib/money";

export class ReturnError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

export type ReturnLineInput = {
  saleLineId: string;
  quantity: number;
  condition: "sellable" | "damaged" | "write_off";
  notes?: string;
};

export type CompleteReturnParams = {
  businessId: string;
  returnId: string;
  userId: string;
  idempotencyKey: string;
};

/**
 * Complete a draft return:
 *  - Validates each line is within the original sale line quantity (net of prior returns)
 *  - Posts stock movements for sellable items
 *  - Applies credit to the source sale first (reduces balanceDue)
 *  - Any leftover creates / tops up a customer credit note (if customer exists)
 *  - Writes a ledger entry per line and marks the return completed
 */
export async function completeReturn(
  tx: Prisma.TransactionClient,
  params: CompleteReturnParams
) {
  const { businessId, returnId, userId, idempotencyKey } = params;

  // ── Idempotency ──
  const inserted = await tx.$executeRaw`
    INSERT INTO "idempotency_keys" ("key", "scope", "userId", "createdAt")
    VALUES (${idempotencyKey}, 'return_complete', ${userId}, NOW())
    ON CONFLICT ("key") DO NOTHING
  `;
  if (inserted === 0) {
    const existing = await tx.idempotencyKey.findUnique({ where: { key: idempotencyKey } });
    if (existing?.resultRef) {
      return { returnId: existing.resultRef, idempotentReplay: true };
    }
    throw new ReturnError("Duplicate request in progress", 409);
  }

  // ── Load return + related ──
  const ret = await tx.return.findFirst({
    where: { id: returnId, businessId },
    include: {
      lines: {
        include: {
          saleLine: {
            include: {
              returnLines: {
                where: { returnRecord: { status: "completed" } },
                select: { quantity: true },
              },
            },
          },
        },
      },
      sale: {
        select: {
          id: true,
          locationId: true,
          customerId: true,
          invoiceNumber: true,
          balanceDue: true,
          paidTotal: true,
          total: true,
          orderId: true,
        },
      },
    },
  });
  if (!ret) throw new ReturnError("Return not found", 404);
  if (ret.status !== "draft") {
    throw new ReturnError(`Return is already ${ret.status}`);
  }
  if (ret.lines.length === 0) {
    throw new ReturnError("Return has no lines");
  }

  // ── Validate quantities and compute total credit ──
  let totalCredit = 0;
  const movements: Array<{
    variantId: string;
    qty: number;
    condition: string;
    unitPrice: number;
    unitCost: number | null;
    lineCredit: number;
  }> = [];

  for (const l of ret.lines) {
    const alreadyReturned = l.saleLine.returnLines.reduce(
      (s, r) => s + Number(r.quantity),
      0
    );
    const soldQty = Number(l.saleLine.quantity);
    const maxReturnable = soldQty - alreadyReturned;
    const requested = Number(l.quantity);
    if (requested > maxReturnable + 0.001) {
      throw new ReturnError(
        `Line ${l.id}: return of ${requested} exceeds remaining returnable ${maxReturnable}`
      );
    }
    totalCredit += Number(l.lineCredit);
    movements.push({
      variantId: l.productVariantId,
      qty: requested,
      condition: l.condition,
      unitPrice: Number(l.unitPrice),
      // Restock at ORIGINAL COGS (per-piece snapshot from the sale line),
      // not current variant purchaseCost — prevents WAC drift on returns.
      unitCost: l.saleLine.unitCostSnapshot
        ? Number(l.saleLine.unitCostSnapshot)
        : null,
      lineCredit: Number(l.lineCredit),
    });
  }
  totalCredit = round2(totalCredit);

  // ── Apply credit to sale balance first ──
  const saleBalance = Number(ret.sale.balanceDue);
  const appliedToSale = round2(Math.min(totalCredit, saleBalance));
  const creditedToCustomer = round2(totalCredit - appliedToSale);

  if (creditedToCustomer > 0.001 && !ret.customerId) {
    throw new ReturnError(
      "Cannot issue credit to walk-in customer — pick a customer on the sale or reduce the return value"
    );
  }

  // ── Stock movements ──
  for (const m of movements) {
    if (m.qty <= 0) continue;
    if (m.condition === "sellable") {
      // Bring stock back in at original COGS (WAC preserved)
      await postStockMovement(tx, {
        businessId,
        locationId: ret.locationId,
        productVariantId: m.variantId,
        movementType: "customer_return",
        quantityDelta: m.qty,
        unitCost: m.unitCost,
        referenceType: "return",
        referenceId: ret.id,
        userId,
        notes: `Return ${ret.returnNumber} · restocked`,
      });
    } else {
      // Damaged / write_off: net zero on-hand with a documented loss
      await postStockMovement(tx, {
        businessId,
        locationId: ret.locationId,
        productVariantId: m.variantId,
        movementType: "customer_return",
        quantityDelta: m.qty,
        referenceType: "return",
        referenceId: ret.id,
        userId,
        notes: `Return ${ret.returnNumber} · ${m.condition} (in)`,
      });
      await postStockMovement(tx, {
        businessId,
        locationId: ret.locationId,
        productVariantId: m.variantId,
        movementType: "damage",
        quantityDelta: -m.qty,
        referenceType: "return",
        referenceId: ret.id,
        userId,
        notes: `Return ${ret.returnNumber} · ${m.condition} (write-off)`,
      });
    }
  }

  // ── Update sale ──
  if (appliedToSale > 0) {
    const newBalance = round2(saleBalance - appliedToSale);
    // Also drop paidTotal? No — paid is what's been paid; balanceDue goes down via credit.
    await tx.sale.update({
      where: { id: ret.sale.id },
      data: {
        balanceDue: dec(Math.max(0, newBalance)),
      },
    });
  }

  // ── Credit note for leftover ──
  if (creditedToCustomer > 0.001 && ret.customerId) {
    await tx.customerCreditNote.create({
      data: {
        businessId,
        customerId: ret.customerId,
        returnId: ret.id,
        amount: dec(creditedToCustomer),
        remaining: dec(creditedToCustomer),
        reason: ret.reason,
        status: "open",
      },
    });
  }

  // ── Mark complete ──
  await tx.return.update({
    where: { id: ret.id },
    data: {
      status: "completed",
      totalCredit: dec(totalCredit),
      appliedToSale: dec(appliedToSale),
      creditedToCustomer: dec(creditedToCustomer),
      completedBy: userId,
      completedAt: new Date(),
    },
  });

  await tx.idempotencyKey.update({
    where: { key: idempotencyKey },
    data: { resultRef: ret.id },
  });

  // If the sale is linked to a wholesale order, refresh order totals so
  // balance due reflects the return credit.
  if (ret.sale.orderId) {
    await refreshOrderTotals(tx, ret.sale.orderId);
  }

  return {
    returnId: ret.id,
    totalCredit,
    appliedToSale,
    creditedToCustomer,
    idempotentReplay: false,
  };
}

/**
 * Suggest an idempotency key for a return completion request.
 * Caller can also pass any UUID.
 */
export function generateReturnNumber(seq: number) {
  return `RTN-${String(seq).padStart(6, "0")}`;
}
