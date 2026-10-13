import { Prisma } from "@prisma/client";
import { postStockMovement } from "@/lib/inventory";
import { round2, dec } from "@/lib/money";

export class StockCountError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

// ─────────────────────────────────────────────────
// START a new stock count from current snapshot
// ─────────────────────────────────────────────────
export type StartStockCountParams = {
  businessId: string;
  locationId: string;
  userId: string;
  notes?: string;
  // Optional: limit to specific variants
  variantIds?: string[];
};

export async function startStockCount(
  tx: Prisma.TransactionClient,
  params: StartStockCountParams
) {
  const { businessId, locationId, userId, notes, variantIds } = params;

  const location = await tx.location.findFirst({
    where: { id: locationId, businessId },
  });
  if (!location) throw new StockCountError("Location not found", 404);

  // Increment sequence
  const seqRows = await tx.$queryRaw<Array<{ countSeq: number }>>`
    UPDATE "businesses" SET "countSeq" = "countSeq" + 1
    WHERE id = ${businessId}
    RETURNING "countSeq"
  `;
  if (!seqRows.length) throw new StockCountError("Business not found", 500);
  const reference = `SC-${String(seqRows[0].countSeq).padStart(6, "0")}`;

  // Get current balances at this location (optionally filtered)
  const balances = await tx.inventoryBalance.findMany({
    where: {
      locationId,
      ...(variantIds && variantIds.length > 0
        ? { productVariantId: { in: variantIds } }
        : {}),
    },
    select: {
      productVariantId: true,
      onHandQty: true,
      productVariant: {
        select: {
          sku: true,
          status: true,
          product: { select: { status: true } },
        },
      },
    },
  });

  // Exclude discontinued / inactive variants
  const active = balances.filter(
    (b) =>
      b.productVariant.status === "active" &&
      b.productVariant.product.status === "active"
  );

  if (active.length === 0) {
    throw new StockCountError("No active stock to count at this branch");
  }

  const count = await tx.stockCount.create({
    data: {
      businessId,
      locationId,
      reference,
      status: "draft",
      notes: notes || null,
      createdBy: userId,
    },
  });

  await tx.stockCountLine.createMany({
    data: active.map((b) => ({
      stockCountId: count.id,
      productVariantId: b.productVariantId,
      systemQty: b.onHandQty,
      countedQty: b.onHandQty,   // default = system (no change) — user adjusts
      differenceQty: new Prisma.Decimal(0),
    })),
  });

  return { id: count.id, reference };
}

// ─────────────────────────────────────────────────
// UPDATE a draft count line (set counted quantity)
// ─────────────────────────────────────────────────
export async function updateCountLine(
  tx: Prisma.TransactionClient,
  params: {
    businessId: string;
    countId: string;
    lineId: string;
    countedQty: number;
    notes?: string;
  }
) {
  const { businessId, countId, lineId, countedQty, notes } = params;

  if (!Number.isFinite(countedQty) || countedQty < 0) {
    throw new StockCountError("Counted quantity must be zero or greater");
  }

  const count = await tx.stockCount.findFirst({
    where: { id: countId, businessId },
  });
  if (!count) throw new StockCountError("Stock count not found", 404);
  if (count.status !== "draft") {
    throw new StockCountError("Can only edit a draft stock count");
  }

  const line = await tx.stockCountLine.findFirst({
    where: { id: lineId, stockCountId: countId },
  });
  if (!line) throw new StockCountError("Line not found", 404);

  const systemQty = Number(line.systemQty);
  const difference = round2(countedQty - systemQty);

  return tx.stockCountLine.update({
    where: { id: lineId },
    data: {
      countedQty: dec(countedQty),
      differenceQty: dec(difference),
      notes: notes || null,
    },
  });
}

// ─────────────────────────────────────────────────
// SUBMIT for approval
// ─────────────────────────────────────────────────
export async function submitStockCount(
  tx: Prisma.TransactionClient,
  params: { businessId: string; countId: string; userId: string }
) {
  const { businessId, countId, userId } = params;

  const count = await tx.stockCount.findFirst({
    where: { id: countId, businessId },
    include: { lines: true },
  });
  if (!count) throw new StockCountError("Stock count not found", 404);
  if (count.status !== "draft") {
    throw new StockCountError(`Count is already ${count.status}`);
  }
  if (count.lines.length === 0) {
    throw new StockCountError("Count has no lines");
  }

  return tx.stockCount.update({
    where: { id: countId },
    data: {
      status: "submitted",
      submittedBy: userId,
      submittedAt: new Date(),
    },
  });
}

// ─────────────────────────────────────────────────
// APPROVE — posts adjustment movements for differences
// ─────────────────────────────────────────────────
export async function approveStockCount(
  tx: Prisma.TransactionClient,
  params: { businessId: string; countId: string; userId: string; reason?: string }
) {
  const { businessId, countId, userId, reason } = params;

  const count = await tx.stockCount.findFirst({
    where: { id: countId, businessId },
    include: { lines: true },
  });
  if (!count) throw new StockCountError("Stock count not found", 404);
  if (count.status !== "submitted") {
    throw new StockCountError(`Count must be submitted before approval (current: ${count.status})`);
  }
  if (count.createdBy === userId) {
    // Allow self-approval for Owner but flag it in the audit trail later.
    // Business can decide. We permit it here for MVP simplicity.
  }

  // Post an adjustment movement per non-zero difference
  let adjusted = 0;
  for (const line of count.lines) {
    const diff = Number(line.differenceQty);
    if (Math.abs(diff) < 0.001) continue;

    await postStockMovement(tx, {
      businessId,
      locationId: count.locationId,
      productVariantId: line.productVariantId,
      movementType: "adjustment",
      quantityDelta: diff,
      referenceType: "stock_count",
      referenceId: count.id,
      userId,
      notes: reason
        ? `Stock count ${count.reference}: ${reason}`
        : `Stock count ${count.reference}`,
      allowNegative: diff < 0, // no — we want to allow going negative here since we're aligning to physical
    });
    adjusted++;
  }

  return tx.stockCount.update({
    where: { id: countId },
    data: {
      status: "approved",
      approvedBy: userId,
      approvedAt: new Date(),
    },
  });
}

// ─────────────────────────────────────────────────
// REJECT
// ─────────────────────────────────────────────────
export async function rejectStockCount(
  tx: Prisma.TransactionClient,
  params: { businessId: string; countId: string; userId: string; reason: string }
) {
  const { businessId, countId, userId, reason } = params;

  const count = await tx.stockCount.findFirst({
    where: { id: countId, businessId },
  });
  if (!count) throw new StockCountError("Stock count not found", 404);
  if (count.status !== "submitted") {
    throw new StockCountError(`Only submitted counts can be rejected`);
  }

  return tx.stockCount.update({
    where: { id: countId },
    data: {
      status: "rejected",
      approvedBy: userId,
      approvedAt: new Date(),
      rejectReason: reason,
    },
  });
}

// ─────────────────────────────────────────────────
// MANUAL STOCK ADJUSTMENT (outside stock count flow)
// ─────────────────────────────────────────────────
export type ManualAdjustmentParams = {
  businessId: string;
  locationId: string;
  productVariantId: string;
  quantityDelta: number;
  reason: string;
  userId: string;
  referenceType?: string;
  referenceId?: string;
  allowNegative?: boolean;
};

export async function postManualAdjustment(
  tx: Prisma.TransactionClient,
  params: ManualAdjustmentParams
) {
  const { businessId, locationId, productVariantId, quantityDelta, reason, userId } = params;

  if (!Number.isFinite(quantityDelta) || quantityDelta === 0) {
    throw new StockCountError("Quantity change must be non-zero");
  }
  if (!reason || reason.trim().length < 3) {
    throw new StockCountError("A reason of at least 3 characters is required");
  }

  return postStockMovement(tx, {
    businessId,
    locationId,
    productVariantId,
    movementType: "adjustment",
    quantityDelta,
    referenceType: params.referenceType ?? "manual_adjustment",
    referenceId: params.referenceId,
    userId,
    notes: reason.trim(),
    allowNegative: params.allowNegative ?? false,
  });
}

// ─────────────────────────────────────────────────
// DAMAGE / BREAKAGE
//   Two movements: +N (into damaged) then −N (write off).
//   Net effect: on-hand down by N; ledger shows both sides.
// ─────────────────────────────────────────────────
export type DamageParams = {
  businessId: string;
  locationId: string;
  productVariantId: string;
  quantity: number;
  reason: string;
  userId: string;
};

export async function postDamage(
  tx: Prisma.TransactionClient,
  params: DamageParams
) {
  const { businessId, locationId, productVariantId, quantity, reason, userId } = params;

  if (!Number.isFinite(quantity) || quantity <= 0) {
    throw new StockCountError("Quantity must be greater than zero");
  }
  if (!reason || reason.trim().length < 3) {
    throw new StockCountError("A reason of at least 3 characters is required");
  }

  // First movement: deduct from sellable on-hand
  await postStockMovement(tx, {
    businessId,
    locationId,
    productVariantId,
    movementType: "damage",
    quantityDelta: -quantity,
    referenceType: "damage",
    userId,
    notes: reason.trim(),
  });

  return { quantity, reason: reason.trim() };
}
