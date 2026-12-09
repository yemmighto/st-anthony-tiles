import { Prisma } from "@prisma/client";
import { postStockMovement } from "@/lib/inventory";
import { round2, dec } from "@/lib/money";

export class PurchaseError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

export type ConfirmReceiptParams = {
  businessId: string;
  receiptId: string;
  userId: string;
  idempotencyKey: string;
};

export type ConfirmReceiptResult = {
  receiptId: string;
  receiptNumber: string;
  totalAmount: number;
  lines: { variantId: string; acceptedQty: number; landedUnitCost: number }[];
  idempotentReplay: boolean;
};

export async function confirmGoodsReceipt(
  tx: Prisma.TransactionClient,
  params: ConfirmReceiptParams
): Promise<ConfirmReceiptResult> {
  const { businessId, receiptId, userId, idempotencyKey } = params;

  // Idempotency
  const inserted = await tx.$executeRaw`
    INSERT INTO "idempotency_keys" ("key", "scope", "userId", "createdAt")
    VALUES (${idempotencyKey}, 'goods_receipt_confirm', ${userId}, NOW())
    ON CONFLICT ("key") DO NOTHING
  `;
  if (inserted === 0) {
    const existing = await tx.idempotencyKey.findUnique({ where: { key: idempotencyKey } });
    if (existing?.resultRef) {
      const r = await tx.goodsReceipt.findUniqueOrThrow({
        where: { id: existing.resultRef },
        include: { lines: true },
      });
      return {
        receiptId: r.id,
        receiptNumber: r.receiptNumber,
        totalAmount: Number(r.totalAmount),
        lines: r.lines.map((l) => ({
          variantId: l.productVariantId,
          acceptedQty: Number(l.acceptedQty),
          landedUnitCost: Number(l.unitCost) + (Number(l.acceptedQty) > 0 ? Number(l.allocatedCost) / Number(l.acceptedQty) : 0),
        })),
        idempotentReplay: true,
      };
    }
    throw new PurchaseError("Duplicate request in progress", 409);
  }

  const receipt = await tx.goodsReceipt.findFirst({
    where: { id: receiptId, businessId },
    include: {
      lines: true,
      purchaseOrder: {
        include: {
          lines: {
            include: {
              productVariant: { select: { piecesPerCarton: true } },
            },
          },
        },
      },
    },
  });
  if (!receipt) throw new PurchaseError("Receipt not found", 404);
  if (receipt.status !== "pending") {
    throw new PurchaseError(`Receipt is ${receipt.status}; cannot confirm`);
  }
  if (receipt.lines.length === 0) {
    throw new PurchaseError("Receipt has no lines");
  }

  // ── Landed cost allocation ────────────────────────
  const extraCost = Number(receipt.extraCostAmount || 0);
  const method = receipt.extraCostMethod;

  // Base for pro-rata
  const lineValues = receipt.lines.map((l) => {
    const accepted = Number(l.acceptedQty);
    const cost = Number(l.unitCost);
    return { line: l, accepted, cost, value: round2(accepted * cost) };
  });
  const totalValue = lineValues.reduce((s, x) => s + x.value, 0);
  const totalQty = lineValues.reduce((s, x) => s + x.accepted, 0);

  let allocatedTotal = 0;
  const allocations = lineValues.map((x) => {
    let alloc = 0;
    if (extraCost > 0 && x.accepted > 0) {
      if (method === "by_qty") {
        alloc = totalQty > 0 ? round2((extraCost * x.accepted) / totalQty) : 0;
      } else {
        // default: by_value
        alloc = totalValue > 0 ? round2((extraCost * x.value) / totalValue) : 0;
      }
    }
    return { ...x, allocatedCost: alloc };
  });

  // Fix rounding drift — last line absorbs remainder
  if (extraCost > 0) {
    const sum = allocations.reduce((s, x) => s + x.allocatedCost, 0);
    const diff = round2(extraCost - sum);
    if (diff !== 0) {
      // Find the largest-value allocation line
      let idx = 0;
      let maxVal = -1;
      allocations.forEach((a, i) => {
        if (a.value > maxVal) { maxVal = a.value; idx = i; }
      });
      allocations[idx].allocatedCost = round2(allocations[idx].allocatedCost + diff);
    }
    allocatedTotal = allocations.reduce((s, x) => s + x.allocatedCost, 0);
  }

  // ── Update each receipt line + post stock movement with WAC ─
  let receiptTotal = 0;
  const confirmedLines: { variantId: string; acceptedQty: number; landedUnitCost: number }[] = [];

  for (const a of allocations) {
    const acceptedQty = a.accepted;
    const unitCost = a.cost;
    const allocatedCost = a.allocatedCost;

    // Landed unit cost for this line (paid + allocated)
    const landedUnitCost =
      acceptedQty > 0 ? round2(unitCost + allocatedCost / acceptedQty) : unitCost;

    // Save allocation back to line
    await tx.goodsReceiptLine.update({
      where: { id: a.line.id },
      data: { allocatedCost: dec(allocatedCost) },
    });

    // Line total = accepted value + allocated cost
    receiptTotal = round2(receiptTotal + a.value + allocatedCost);

    // Only accepted qty touches on-hand
    if (acceptedQty > 0) {
      await postStockMovement(tx, {
        businessId,
        locationId: receipt.locationId,
        productVariantId: a.line.productVariantId,
        movementType: "purchase_receipt",
        quantityDelta: acceptedQty,
        referenceType: "goods_receipt",
        referenceId: receipt.id,
        userId,
        notes: `Receipt ${receipt.receiptNumber}`,
        unitCost: landedUnitCost,
      });
    }

    // Damaged qty: record separately (no on-hand movement for MVP; tracked on the line)
    // Future step: post to damaged bucket.

    confirmedLines.push({
      variantId: a.line.productVariantId,
      acceptedQty,
      landedUnitCost,
    });
  }

  // ── Apply supplier unallocated credit (if any) ────
  let creditApplied = 0;
  let finalPaidTotal = 0;
  let finalBalanceDue = receiptTotal;

  const supplier = await tx.supplier.findFirst({
    where: { id: receipt.supplierId, businessId },
    select: { unallocatedCredit: true },
  });
  const available = Number(supplier?.unallocatedCredit ?? 0);
  if (available > 0.001 && receiptTotal > 0.001) {
    creditApplied = round2(Math.min(available, receiptTotal));
    finalPaidTotal = creditApplied;
    finalBalanceDue = round2(receiptTotal - creditApplied);
    await tx.supplier.update({
      where: { id: receipt.supplierId },
      data: { unallocatedCredit: { decrement: dec(creditApplied) } },
    });
  }

  // ── Update receipt totals + status ────────────────
  const creditNote = creditApplied > 0
    ? (receipt.notes ? `${receipt.notes}\n` : "") +
      `Credit applied: ${creditApplied.toLocaleString()}`
    : receipt.notes;

  await tx.goodsReceipt.update({
    where: { id: receipt.id },
    data: {
      status: "confirmed",
      confirmedAt: new Date(),
      totalAmount: dec(receiptTotal),
      paidTotal: dec(finalPaidTotal),
      balanceDue: dec(finalBalanceDue),
      notes: creditNote,
    },
  });

  // ── Update PO status based on total received qty ──
  // received is in PIECES (GoodsReceiptLine.acceptedQty semantics);
  // orderedQty is in CARTONS. Convert ordered to pieces for piece variants
  // using the variant's current piecesPerCarton.
  const poLines = receipt.purchaseOrder.lines;
  let allReceived = true;
  let anyReceived = false;
  for (const poLine of poLines) {
    const receivedAgg = await tx.goodsReceiptLine.aggregate({
      where: {
        purchaseOrderLineId: poLine.id,
        goodsReceipt: { status: "confirmed" },
      },
      _sum: { acceptedQty: true },
    });
    const received = Number(receivedAgg._sum.acceptedQty ?? 0);
    const ppc = poLine.productVariant?.piecesPerCarton ?? null;
    const orderedInUnits =
      ppc != null && ppc > 0
        ? Number(poLine.orderedQty) * ppc
        : Number(poLine.orderedQty);
    if (received > 0) anyReceived = true;
    if (received + 0.001 < orderedInUnits) allReceived = false;
  }
  const newPoStatus = allReceived ? "received" : anyReceived ? "partially_received" : "approved";
  await tx.purchaseOrder.update({
    where: { id: receipt.purchaseOrderId },
    data: { status: newPoStatus },
  });

  // Point idempotency key at receipt
  await tx.idempotencyKey.update({
    where: { key: idempotencyKey },
    data: { resultRef: receipt.id },
  });

  return {
    receiptId: receipt.id,
    receiptNumber: receipt.receiptNumber,
    totalAmount: receiptTotal,
    lines: confirmedLines,
    idempotentReplay: false,
  };
}

// ─────────────────────────────────────────────────
// Record supplier payment
// Allocation order:
//   1. Opening balances (oldest first)
//   2. Unpaid goods receipts (oldest first by confirmedAt)
//   3. Leftover → supplier.unallocatedCredit (money on account)
// ─────────────────────────────────────────────────
export type RecordSupplierPaymentParams = {
  businessId: string;
  supplierId: string;
  amount: number;
  method: "cash" | "transfer" | "pos" | "cheque";
  reference?: string;
  notes?: string;
  userId: string;
  idempotencyKey: string;
};

export async function recordSupplierPayment(
  tx: Prisma.TransactionClient,
  params: RecordSupplierPaymentParams
): Promise<{
  paymentId: string;
  amount: number;
  allocated: {
    kind: "goods_receipt" | "opening_balance";
    id: string;
    label: string;
    amount: number;
  }[];
  unallocated: number;
  idempotentReplay: boolean;
}> {
  const { businessId, supplierId, amount, method, reference, notes, userId, idempotencyKey } = params;

  if (!Number.isFinite(amount) || amount <= 0) {
    throw new PurchaseError("Amount must be greater than zero");
  }

  // ── Idempotency ──────────────────────────────────────
  const inserted = await tx.$executeRaw`
    INSERT INTO "idempotency_keys" ("key", "scope", "userId", "createdAt")
    VALUES (${idempotencyKey}, 'supplier_payment', ${userId}, NOW())
    ON CONFLICT ("key") DO NOTHING
  `;
  if (inserted === 0) {
    const existing = await tx.idempotencyKey.findUnique({ where: { key: idempotencyKey } });
    if (existing?.resultRef) {
      const p = await tx.supplierPayment.findUniqueOrThrow({
        where: { id: existing.resultRef },
        include: {
          allocations: {
            include: {
              goodsReceipt: { select: { receiptNumber: true } },
              openingBalance: { select: { id: true, notes: true } },
            },
          },
        },
      });
      return {
        paymentId: p.id,
        amount: Number(p.amount),
        allocated: p.allocations.map((a) => ({
          kind: a.goodsReceiptId ? "goods_receipt" : "opening_balance",
          id: a.goodsReceiptId ?? a.openingBalanceId!,
          label: a.goodsReceipt
            ? a.goodsReceipt.receiptNumber
            : `Opening balance${a.openingBalance?.notes ? ` — ${a.openingBalance.notes}` : ""}`,
          amount: Number(a.amountAllocated),
        })),
        unallocated: 0,
        idempotentReplay: true,
      };
    }
    throw new PurchaseError("Duplicate request in progress", 409);
  }

  // ── Validate supplier ────────────────────────────────
  const supplier = await tx.supplier.findFirst({ where: { id: supplierId, businessId } });
  if (!supplier) throw new PurchaseError("Supplier not found", 404);

  // ── Load opening balances + unpaid receipts ──────────
  const [openingBalances, unpaidReceipts] = await Promise.all([
    tx.supplierOpeningBalance.findMany({
      where: { supplierId, businessId },
      orderBy: { createdAt: "asc" },
      select: { id: true, amount: true, notes: true },
    }),
    tx.goodsReceipt.findMany({
      where: { supplierId, businessId, status: "confirmed", balanceDue: { gt: 0 } },
      orderBy: { confirmedAt: "asc" },
      select: { id: true, receiptNumber: true, balanceDue: true },
    }),
  ]);

  let remaining = round2(amount);
  const allocations: {
    goodsReceiptId?: string;
    openingBalanceId?: string;
    amount: number;
  }[] = [];

  // ── 1. Opening balances first ────────────────────────
  for (const ob of openingBalances) {
    if (remaining <= 0.001) break;
    const obNet = Number(ob.amount);
    if (obNet <= 0) continue; // skip credit-side opening balances
    const alreadyAllocated = await tx.supplierPaymentAllocation.aggregate({
      where: { openingBalanceId: ob.id },
      _sum: { amountAllocated: true },
    });
    const consumed = Number(alreadyAllocated._sum.amountAllocated ?? 0);
    const due = round2(obNet - consumed);
    if (due <= 0.001) continue;

    const take = Math.min(due, remaining);
    if (take > 0.001) {
      allocations.push({ openingBalanceId: ob.id, amount: round2(take) });
      remaining = round2(remaining - take);
    }
  }

  // ── 2. Unpaid goods receipts ─────────────────────────
  for (const r of unpaidReceipts) {
    if (remaining <= 0.001) break;
    const due = Number(r.balanceDue);
    const take = Math.min(due, remaining);
    if (take > 0.001) {
      allocations.push({ goodsReceiptId: r.id, amount: round2(take) });
      remaining = round2(remaining - take);
    }
  }

  // ── 3. Create payment + allocations ──────────────────
  const payment = await tx.supplierPayment.create({
    data: {
      businessId,
      supplierId,
      amount: dec(amount),
      method,
      reference: reference || null,
      notes: notes || null,
      paidBy: userId,
      allocations: {
        create: allocations.map((a) => ({
          goodsReceiptId: a.goodsReceiptId ?? null,
          openingBalanceId: a.openingBalanceId ?? null,
          amountAllocated: dec(a.amount),
        })),
      },
    },
  });

  // ── 4. Apply allocations to goods receipts ───────────
  for (const a of allocations) {
    if (!a.goodsReceiptId) continue;
    const r = await tx.goodsReceipt.findUniqueOrThrow({
      where: { id: a.goodsReceiptId },
      select: { paidTotal: true, balanceDue: true },
    });
    const newPaid = round2(Number(r.paidTotal) + a.amount);
    const newBalance = round2(Number(r.balanceDue) - a.amount);
    await tx.goodsReceipt.update({
      where: { id: a.goodsReceiptId },
      data: {
        paidTotal: dec(newPaid),
        balanceDue: dec(Math.max(0, newBalance)),
      },
    });
  }
  // Opening balances: consumption derived from allocations sum.

  // ── 5. Leftover → unallocatedCredit ──────────────────
  if (remaining > 0.001) {
    await tx.supplier.update({
      where: { id: supplierId },
      data: {
        unallocatedCredit: { increment: dec(remaining) },
      },
    });
  }

  // ── 6. Point idempotency at payment ──────────────────
  await tx.idempotencyKey.update({
    where: { key: idempotencyKey },
    data: { resultRef: payment.id },
  });

  return {
    paymentId: payment.id,
    amount,
    allocated: allocations.map((a) => {
      if (a.goodsReceiptId) {
        const r = unpaidReceipts.find((x) => x.id === a.goodsReceiptId);
        return {
          kind: "goods_receipt" as const,
          id: a.goodsReceiptId,
          label: r?.receiptNumber ?? "",
          amount: a.amount,
        };
      }
      const ob = openingBalances.find((x) => x.id === a.openingBalanceId);
      return {
        kind: "opening_balance" as const,
        id: a.openingBalanceId!,
        label: `Opening balance${ob?.notes ? ` — ${ob.notes}` : ""}`,
        amount: a.amount,
      };
    }),
    unallocated: remaining,
    idempotentReplay: false,
  };
}

