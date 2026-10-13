import { Prisma } from "@prisma/client";
import { postStockMovement } from "@/lib/inventory";
import { round2, dec } from "@/lib/money";

export class SupplierReturnError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

export type SupplierReturnLineInput = {
  goodsReceiptLineId: string;
  quantity: number;
  notes?: string;
};

export type CompleteSupplierReturnParams = {
  businessId: string;
  returnId: string;
  userId: string;
  idempotencyKey: string;
};

/**
 * Complete a draft supplier return:
 *   - Validates each line against the original goods receipt line (net of prior returns)
 *   - Deducts stock from sellable on-hand at the source location
 *   - Reduces the goods receipt's balance due (supplier payable)
 *   - Any leftover becomes a supplier credit note (money the supplier owes us)
 *   - Writes a stock ledger entry per line
 */
export async function completeSupplierReturn(
  tx: Prisma.TransactionClient,
  params: CompleteSupplierReturnParams
) {
  const { businessId, returnId, userId, idempotencyKey } = params;

  // ── Idempotency ──
  const inserted = await tx.$executeRaw`
    INSERT INTO "idempotency_keys" ("key", "scope", "userId", "createdAt")
    VALUES (${idempotencyKey}, 'supplier_return_complete', ${userId}, NOW())
    ON CONFLICT ("key") DO NOTHING
  `;
  if (inserted === 0) {
    const existing = await tx.idempotencyKey.findUnique({ where: { key: idempotencyKey } });
    if (existing?.resultRef) {
      return { returnId: existing.resultRef, idempotentReplay: true };
    }
    throw new SupplierReturnError("Duplicate request in progress", 409);
  }

  // ── Load return ──
  const ret = await tx.supplierReturn.findFirst({
    where: { id: returnId, businessId },
    include: {
      lines: {
        include: {
          goodsReceiptLine: {
            include: {
              supplierReturnLines: {
                where: { supplierReturn: { status: "completed" } },
                select: { quantity: true },
              },
            },
          },
        },
      },
      goodsReceipt: {
        select: {
          id: true,
          receiptNumber: true,
          balanceDue: true,
        },
      },
    },
  });
  if (!ret) throw new SupplierReturnError("Supplier return not found", 404);
  if (ret.status !== "draft") {
    throw new SupplierReturnError(`Return is already ${ret.status}`);
  }
  if (ret.lines.length === 0) {
    throw new SupplierReturnError("Return has no lines");
  }

  // ── Validate quantities and total credit ──
  let totalCredit = 0;
  const movements: Array<{
    variantId: string;
    qty: number;
    unitCost: number;
    lineCredit: number;
  }> = [];

  for (const l of ret.lines) {
    const alreadyReturned = l.goodsReceiptLine.supplierReturnLines.reduce(
      (s, r) => s + Number(r.quantity),
      0
    );
    const receivedQty = Number(l.goodsReceiptLine.acceptedQty);
    const maxReturnable = receivedQty - alreadyReturned;
    const requested = Number(l.quantity);
    if (requested > maxReturnable + 0.001) {
      throw new SupplierReturnError(
        `Line ${l.id}: return of ${requested} exceeds remaining returnable ${maxReturnable}`
      );
    }
    totalCredit += Number(l.lineCredit);
    movements.push({
      variantId: l.productVariantId,
      qty: requested,
      unitCost: Number(l.unitCost),
      lineCredit: Number(l.lineCredit),
    });
  }
  totalCredit = round2(totalCredit);

  // ── Apply credit to the goods receipt balance first ──
  const receiptBalance = Number(ret.goodsReceipt.balanceDue);
  const appliedToReceipt = round2(Math.min(totalCredit, receiptBalance));
  const creditNoteAmount = round2(totalCredit - appliedToReceipt);

  // ── Stock movements (deduct from sellable on-hand) ──
  for (const m of movements) {
    if (m.qty <= 0) continue;
    await postStockMovement(tx, {
      businessId,
      locationId: ret.locationId,
      productVariantId: m.variantId,
      movementType: "supplier_return",
      quantityDelta: -m.qty,
      referenceType: "supplier_return",
      referenceId: ret.id,
      userId,
      notes: `Supplier return ${ret.reference} · receipt ${ret.goodsReceipt.receiptNumber}`,
    });
  }

  // ── Update goods receipt balance ──
  if (appliedToReceipt > 0) {
    const newBalance = round2(receiptBalance - appliedToReceipt);
    await tx.goodsReceipt.update({
      where: { id: ret.goodsReceipt.id },
      data: { balanceDue: dec(Math.max(0, newBalance)) },
    });
  }

  // ── Supplier credit note for leftover ──
  if (creditNoteAmount > 0.001) {
    await tx.supplierCreditNote.create({
      data: {
        businessId,
        supplierId: ret.supplierId,
        supplierReturnId: ret.id,
        amount: dec(creditNoteAmount),
        remaining: dec(creditNoteAmount),
        reason: ret.reason,
        status: "open",
      },
    });
  }

  // ── Mark complete ──
  await tx.supplierReturn.update({
    where: { id: ret.id },
    data: {
      status: "completed",
      totalCredit: dec(totalCredit),
      appliedToReceipt: dec(appliedToReceipt),
      creditNoteAmount: dec(creditNoteAmount),
      completedBy: userId,
      completedAt: new Date(),
    },
  });

  await tx.idempotencyKey.update({
    where: { key: idempotencyKey },
    data: { resultRef: ret.id },
  });

  return {
    returnId: ret.id,
    totalCredit,
    appliedToReceipt,
    creditNoteAmount,
    idempotentReplay: false,
  };
}
