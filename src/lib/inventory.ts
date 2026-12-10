import { Prisma, PrismaClient } from "@prisma/client";
import { round2 } from "@/lib/money";

export const MOVEMENT_TYPES = [
  "opening",
  "purchase_receipt",
  "sale",
  "customer_return",
  "supplier_return",
  "transfer_out",
  "transfer_in",
  "damage",
  "adjustment",
  "reversal",
] as const;

export type MovementType = (typeof MOVEMENT_TYPES)[number];

export async function postStockMovement(
  tx: Prisma.TransactionClient,
  params: {
    businessId: string;
    locationId: string;
    productVariantId: string;
    movementType: MovementType;
    quantityDelta: number;
    referenceType?: string;
    referenceId?: string;
    userId?: string;
    notes?: string;
    allowNegative?: boolean;
    /**
     * If provided and quantityDelta > 0, updates the location's weighted-average cost:
     *   newAvg = (beforeQty * currentAvg + delta * unitCost) / (beforeQty + delta)
     * Ignored when quantityDelta <= 0.
     */
    unitCost?: number | null;
  }
): Promise<{ movementId: string; beforeQty: number; afterQty: number; newAverageCost?: number }> {
  const {
    businessId,
    locationId,
    productVariantId,
    movementType,
    quantityDelta,
    referenceType,
    referenceId,
    userId,
    notes,
    allowNegative = false,
    unitCost: rawUnitCost = null,
  } = params;

  let unitCost = rawUnitCost;

  if (!Number.isFinite(quantityDelta) || quantityDelta === 0) {
    throw new Error("quantityDelta must be a non-zero number");
  }

  // 1) Ensure balance row exists
  await tx.inventoryBalance.upsert({
    where: { locationId_productVariantId: { locationId, productVariantId } },
    create: { locationId, productVariantId, onHandQty: 0, averageCost: 0 },
    update: {},
  });

  // 2) Lock
  const locked = await tx.$queryRaw<Array<{ id: string }>>`
    SELECT id FROM "inventory_balances"
    WHERE "locationId" = ${locationId} AND "productVariantId" = ${productVariantId}
    FOR UPDATE
  `;
  if (locked.length === 0) throw new Error("Balance row not found after upsert");
  const balanceId = locked[0].id;

  // 3) Fresh read
  const balance = await tx.inventoryBalance.findUniqueOrThrow({ where: { id: balanceId } });
  const before = Number(balance.onHandQty);
  const currentAvg = Number(balance.averageCost);
  const after = before + quantityDelta;

  if (!allowNegative && after < 0) {
    throw new Error(
      `Insufficient stock: have ${before}, tried to subtract ${-quantityDelta}`
    );
  }

  // 4) Write ledger
  const movement = await tx.stockMovement.create({
    data: {
      businessId,
      locationId,
      productVariantId,
      movementType,
      quantityDelta: new Prisma.Decimal(quantityDelta),
      beforeQty: new Prisma.Decimal(before),
      afterQty: new Prisma.Decimal(after),
      referenceType: referenceType ?? null,
      referenceId: referenceId ?? null,
      userId: userId ?? null,
      notes: notes ?? null,
    },
  });

  // 4b) Auto-seed WAC on first inflow when caller didn't pass unitCost.
  // Fires only when current WAC is 0 (never overwrites a real average).
  // Covers: manual adjustments, stock count overshoots, transfer-in
  // fallback, customer returns when original COGS unavailable.
  if (unitCost == null && quantityDelta > 0 && currentAvg === 0) {
    const variant = await tx.productVariant.findUnique({
      where: { id: productVariantId },
      select: { purchaseCost: true, piecesPerCarton: true },
    });
    if (variant?.purchaseCost != null && Number(variant.purchaseCost) > 0) {
      unitCost =
        variant.piecesPerCarton != null && variant.piecesPerCarton > 0
          ? Number(variant.purchaseCost) / variant.piecesPerCarton
          : Number(variant.purchaseCost);
    }
  }

  // 5) Compute new average cost (only for positive inflow with unitCost provided)
  let newAverageCost: number | undefined;
  if (unitCost != null && quantityDelta > 0) {
    newAverageCost = round2(
      (before * currentAvg + quantityDelta * unitCost) / (before + quantityDelta)
    );
  }

  // 6) Update balance
  await tx.inventoryBalance.update({
    where: { id: balanceId },
    data: {
      onHandQty: new Prisma.Decimal(after),
      ...(newAverageCost != null ? { averageCost: new Prisma.Decimal(newAverageCost) } : {}),
      version: { increment: 1 },
    },
  });

  return { movementId: movement.id, beforeQty: before, afterQty: after, newAverageCost };
}

export async function getStock(
  prisma: PrismaClient,
  locationId: string,
  productVariantId: string
) {
  const bal = await prisma.inventoryBalance.findUnique({
    where: { locationId_productVariantId: { locationId, productVariantId } },
  });
  if (!bal) return { onHand: 0, reserved: 0, damaged: 0, available: 0, averageCost: 0 };
  const onHand = Number(bal.onHandQty);
  const reserved = Number(bal.reservedQty);
  const damaged = Number(bal.damagedQty);
  return {
    onHand,
    reserved,
    damaged,
    available: onHand - reserved,
    averageCost: Number(bal.averageCost),
  };
}
