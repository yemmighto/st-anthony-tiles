import { Prisma } from "@prisma/client";
import { postStockMovement } from "@/lib/inventory";
import { round2, dec } from "@/lib/money";

export type SaleItemInput = {
  variantId: string;
  quantity: number;
  unitPrice?: number;
  discount?: number;
  remark?: string | null;
  // Piece-tracked variants only:
  soldCartons?: number | null;
  soldPieces?: number | null;
  piecesPerCartonSnap?: number | null;
  piecePrice?: number | null;
};

export type SalePaymentInput = {
  method: "cash" | "transfer" | "pos";
  amount: number;
  reference?: string;
};

export type FinalizeSaleParams = {
  businessId: string;
  locationId: string;
  cashierId: string;
  customerId?: string | null;
  items: SaleItemInput[];
  payments: SalePaymentInput[];
  notes?: string;
  idempotencyKey: string;
  hasCreditPermission: boolean;
};

export type FinalizeSaleResult = {
  saleId: string;
  invoiceNumber: string;
  subtotal: number;
  discountTotal: number;
  total: number;
  paidTotal: number;
  balanceDue: number;
  idempotentReplay: boolean;
};

export class SaleValidationError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

export async function finalizeSale(
  prisma: Prisma.TransactionClient,
  params: FinalizeSaleParams
): Promise<FinalizeSaleResult> {
  const {
    businessId,
    locationId,
    cashierId,
    customerId = null,
    items,
    payments,
    notes,
    idempotencyKey,
    hasCreditPermission,
  } = params;

  if (!items.length) throw new SaleValidationError("Cart is empty");

  // ── 1) Idempotency reserve ─────────────────────────
  const inserted = await prisma.$executeRaw`
    INSERT INTO "idempotency_keys" ("key", "scope", "userId", "createdAt")
    VALUES (${idempotencyKey}, 'sale', ${cashierId}, NOW())
    ON CONFLICT ("key") DO NOTHING
  `;

  if (inserted === 0) {
    const existing = await prisma.idempotencyKey.findUnique({
      where: { key: idempotencyKey },
    });
    if (existing?.resultRef) {
      const sale = await prisma.sale.findUniqueOrThrow({
        where: { id: existing.resultRef },
      });
      return {
        saleId: sale.id,
        invoiceNumber: sale.invoiceNumber,
        subtotal: Number(sale.subtotal),
        discountTotal: Number(sale.discountTotal),
        total: Number(sale.total),
        paidTotal: Number(sale.paidTotal),
        balanceDue: Number(sale.balanceDue),
        idempotentReplay: true,
      };
    }
    throw new SaleValidationError("Duplicate request in progress", 409);
  }

  // ── 2) Load variants ──────────────────────────────
  const variantIds = Array.from(new Set(items.map((i) => i.variantId)));
  const variants = await prisma.productVariant.findMany({
    where: { id: { in: variantIds }, product: { businessId } },
    select: { id: true, sku: true, purchaseCost: true, retailPrice: true, piecesPerCarton: true },
  });
  if (variants.length !== variantIds.length) {
    throw new SaleValidationError("One or more products no longer exist");
  }
  const variantMap = new Map(variants.map((v) => [v.id, v]));

  // ── 3) Totals ─────────────────────────────────────
  let subtotal = 0;
  let discountTotal = 0;
  const computedLines = items.map((item) => {
    const v = variantMap.get(item.variantId)!;
    const qty = Number(item.quantity);
    if (!Number.isFinite(qty) || qty <= 0) {
      throw new SaleValidationError(`Invalid quantity for ${v.sku}`);
    }
    // SAFETY: piece-tracked variants must be sold via dual counters.
    // The variant's own piecesPerCarton is authoritative (not the payload).
    const variantHasPieces = v.piecesPerCarton != null && v.piecesPerCarton > 0;
    if (variantHasPieces && item.soldCartons == null && item.soldPieces == null) {
      throw new SaleValidationError(
        `${v.sku}: piece-tracked variant must send soldCartons/soldPieces — please refresh the POS and try again`
      );
    }

    const piecesSnap = item.piecesPerCartonSnap ?? null;
    const hasPieces = piecesSnap != null && piecesSnap > 0;

    const unitPrice =
      item.unitPrice != null ? Number(item.unitPrice) : Number(v.retailPrice ?? 0);
    const discount = item.discount ? Number(item.discount) : 0;
    if (unitPrice < 0) throw new SaleValidationError("Unit price cannot be negative");
    if (discount < 0) throw new SaleValidationError("Discount cannot be negative");

    let qtyInPieces: number;
    let soldCartons: number | null = null;
    let soldPieces: number | null = null;
    let piecePriceUsed: number | null = null;
    let lineGross: number;

    if (hasPieces) {
      // ─── Piece-tracked variant: quantity = total pieces = cartons*ppc + pieces ───
      const cartons = item.soldCartons ?? 0;
      const pieces  = item.soldPieces  ?? 0;
      const piecePrice = item.piecePrice != null ? Number(item.piecePrice) : 0;

      if (!Number.isInteger(cartons) || cartons < 0) {
        throw new SaleValidationError(`Invalid carton count for ${v.sku}`);
      }
      if (!Number.isInteger(pieces) || pieces < 0 || pieces >= piecesSnap!) {
        throw new SaleValidationError(
          `${v.sku}: pieces must be 0-${piecesSnap! - 1} (got ${pieces})`
        );
      }
      if (piecePrice < 0) {
        throw new SaleValidationError("Piece price cannot be negative");
      }
      const expected = cartons * piecesSnap! + pieces;
      if (Math.abs(expected - qty) > 0.001) {
        throw new SaleValidationError(
          `${v.sku}: quantity mismatch (expected ${expected} pieces, got ${qty})`
        );
      }

      qtyInPieces      = expected;
      soldCartons      = cartons;
      soldPieces       = pieces;
      piecePriceUsed   = piecePrice;
      lineGross        = round2(cartons * unitPrice + pieces * piecePrice);
    } else {
      // ─── Legacy variant: quantity is in base units ───
      qtyInPieces = qty;
      lineGross = round2(unitPrice * qty);
    }

    const lineNet = round2(lineGross - discount);

    subtotal = round2(subtotal + lineGross);
    discountTotal = round2(discountTotal + discount);

    return {
      variantId: v.id,
      quantity: qtyInPieces,
      unitPrice,
      discount,
      lineTotal: lineNet,
      unitCostSnapshot: v.purchaseCost
        ? (v.piecesPerCarton != null && v.piecesPerCarton > 0
            ? Number(v.purchaseCost) / v.piecesPerCarton
            : Number(v.purchaseCost))
        : null,
      remark: item.remark?.toString().trim() || null,
      soldCartons,
      soldPieces,
      piecesPerCartonSnap: hasPieces ? piecesSnap : null,
      piecePriceUsed,
      qtyInPieces,
    };
  });

  const total = round2(subtotal - discountTotal);
  const paidTotal = round2(payments.reduce((s, p) => s + Number(p.amount), 0));

  if (paidTotal < 0) throw new SaleValidationError("Payment cannot be negative");
  if (paidTotal > total + 0.001) {
    throw new SaleValidationError(
      `Total payments exceed sale total`
    );
  }

  const balanceDue = round2(total - paidTotal);

  // ── 3b) Apply customer unallocated credit (if any) ──
  let creditApplied = 0;
  let finalPaidTotal = paidTotal;
  let finalBalanceDue = balanceDue;

  if (customerId && balanceDue > 0.001) {
    const custCredit = await prisma.customer.findFirst({
      where: { id: customerId, businessId },
      select: { unallocatedCredit: true },
    });
    const available = Number(custCredit?.unallocatedCredit ?? 0);
    if (available > 0.001) {
      creditApplied = round2(Math.min(available, balanceDue));
      finalPaidTotal = round2(paidTotal + creditApplied);
      finalBalanceDue = round2(balanceDue - creditApplied);
      await prisma.customer.update({
        where: { id: customerId },
        data: { unallocatedCredit: { decrement: dec(creditApplied) } },
      });
    }
  }

  // ── 4) Credit rules ───────────────────────────────
  if (balanceDue > 0.001) {
    if (!hasCreditPermission) {
      throw new SaleValidationError(
        "You do not have permission to record credit sales",
        403
      );
    }
    if (!customerId) {
      throw new SaleValidationError("Credit sales require a customer");
    }
    const customer = await prisma.customer.findFirst({
      where: { id: customerId, businessId },
      select: { id: true, name: true, creditLimit: true },
    });
    if (!customer) throw new SaleValidationError("Customer not found");

    if (customer.creditLimit != null) {
      const [salesDebt, openingDebt, creditsAgg] = await Promise.all([
        prisma.sale.aggregate({
          where: { customerId, status: "finalized", balanceDue: { gt: 0 } },
          _sum: { balanceDue: true },
        }),
        prisma.customerOpeningBalance.aggregate({
          where: { customerId, businessId },
          _sum: { amount: true },
        }),
        prisma.customerCreditNote.aggregate({
          where: { customerId, businessId, status: "open" },
          _sum: { remaining: true },
        }),
      ]);
      const currentDebt = round2(
        Number(salesDebt._sum.balanceDue ?? 0) +
          Number(openingDebt._sum.amount ?? 0) -
          Number(creditsAgg._sum.remaining ?? 0)
      );
      const newDebt = round2(currentDebt + balanceDue);
      const limit = Number(customer.creditLimit);
      if (newDebt > limit) {
        throw new SaleValidationError(
          `Credit limit exceeded for ${customer.name}. Would owe ₦${newDebt.toLocaleString()} (limit ₦${limit.toLocaleString()})`,
          403
        );
      }
    }
  }

  // ── 5) Pre-check stock availability per line (friendly 400) ─
  for (const l of computedLines) {
    const bal = await prisma.inventoryBalance.findUnique({
      where: {
        locationId_productVariantId: {
          locationId,
          productVariantId: l.variantId,
        },
      },
      select: { onHandQty: true, reservedQty: true },
    });
    const onHand = bal ? Number(bal.onHandQty) : 0;
    const reserved = bal ? Number(bal.reservedQty) : 0;
    const available = onHand - reserved;
    if (l.qtyInPieces > available + 0.001) {
      throw new SaleValidationError(
        `Insufficient stock for ${l.variantId}: have ${available}, requested ${l.quantity}`
      );
    }
  }

  // ── 5) Invoice number ─────────────────────────────
  const seqRows = await prisma.$queryRaw<Array<{ invoiceSeq: number }>>`
    UPDATE "businesses"
    SET "invoiceSeq" = "invoiceSeq" + 1
    WHERE id = ${businessId}
    RETURNING "invoiceSeq"
  `;
  if (!seqRows.length) throw new SaleValidationError("Business not found", 500);
  const seq = seqRows[0].invoiceSeq;
  const invoiceNumber = `INV-${String(seq).padStart(6, "0")}`;

  // ── 6) Create sale ────────────────────────────────
  const sale = await prisma.sale.create({
    data: {
      businessId,
      locationId,
      cashierId,
      customerId,
      invoiceNumber,
      status: "finalized",
      subtotal: dec(subtotal),
      discountTotal: dec(discountTotal),
      taxTotal: dec(0),
      total: dec(total),
      paidTotal: dec(finalPaidTotal),
      balanceDue: dec(finalBalanceDue),
      notes: notes || null,
      lines: {
        create: computedLines.map((l) => ({
          productVariantId: l.variantId,
          quantity: new Prisma.Decimal(l.quantity),
          unitPrice: dec(l.unitPrice),
          discount: dec(l.discount),
          lineTotal: dec(l.lineTotal),
          unitCostSnapshot:
            l.unitCostSnapshot == null ? null : dec(l.unitCostSnapshot),
          remark: l.remark,
          soldCartons: l.soldCartons,
          soldPieces: l.soldPieces,
          piecesPerCartonSnap: l.piecesPerCartonSnap,
          piecePriceUsed: l.piecePriceUsed == null ? null : dec(l.piecePriceUsed),
        })),
      },
      payments: {
        create: [
          ...payments.map((p) => ({
            method: p.method,
            amount: dec(p.amount),
            reference: p.reference || null,
          })),
          ...(creditApplied > 0
            ? [
                {
                  method: "credit",
                  amount: dec(creditApplied),
                  reference: "Applied from customer credit balance",
                },
              ]
            : []),
        ],
      },
    },
    select: { id: true, invoiceNumber: true },
  });

  // ── 7) Stock movements ────────────────────────────
  for (const l of computedLines) {
    await postStockMovement(prisma, {
      businessId,
      locationId,
      productVariantId: l.variantId,
      movementType: "sale",
      quantityDelta: -l.qtyInPieces,
      referenceType: "sale",
      referenceId: sale.id,
      userId: cashierId,
      notes: `Sale ${invoiceNumber}`,
    });
  }

  // ── 8) Point idempotency key at sale ──────────────
  await prisma.idempotencyKey.update({
    where: { key: idempotencyKey },
    data: { resultRef: sale.id },
  });

  return {
    saleId: sale.id,
    invoiceNumber,
    subtotal,
    discountTotal,
    total,
    paidTotal,
    balanceDue,
    idempotentReplay: false,
  };
}
