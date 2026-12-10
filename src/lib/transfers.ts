import { Prisma } from "@prisma/client";
import { postStockMovement } from "@/lib/inventory";
import { round2, dec } from "@/lib/money";

export class TransferError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

// ─────────────────────────────────────────────────
// DISPATCH
// ─────────────────────────────────────────────────
export type DispatchTransferParams = {
  businessId: string;
  transferId: string;
  userId: string;
  idempotencyKey: string;
  dispatchedQuantities: { lineId: string; dispatchedQty: number }[];
};

export async function dispatchTransfer(
  tx: Prisma.TransactionClient,
  params: DispatchTransferParams
) {
  const { businessId, transferId, userId, idempotencyKey, dispatchedQuantities } = params;

  // Idempotency
  const inserted = await tx.$executeRaw`
    INSERT INTO "idempotency_keys" ("key", "scope", "userId", "createdAt")
    VALUES (${idempotencyKey}, 'transfer_dispatch', ${userId}, NOW())
    ON CONFLICT ("key") DO NOTHING
  `;
  if (inserted === 0) {
    const existing = await tx.idempotencyKey.findUnique({ where: { key: idempotencyKey } });
    if (existing?.resultRef) {
      return { transferId: existing.resultRef, idempotentReplay: true };
    }
    throw new TransferError("Duplicate request in progress", 409);
  }

  const transfer = await tx.stockTransfer.findFirst({
    where: { id: transferId, businessId },
    include: { lines: true },
  });
  if (!transfer) throw new TransferError("Transfer not found", 404);
  if (transfer.status !== "approved") {
    throw new TransferError(`Transfer must be approved before dispatch (current: ${transfer.status})`);
  }

  const lineMap = new Map(transfer.lines.map((l) => [l.id, l]));
  const hasAny = dispatchedQuantities.some((d) => d.dispatchedQty > 0);
  if (!hasAny) throw new TransferError("No dispatched quantities provided");

  // Deduct from source with postStockMovement (which enforces availability)
  for (const d of dispatchedQuantities) {
    const line = lineMap.get(d.lineId);
    if (!line) throw new TransferError(`Line ${d.lineId} not found in this transfer`);
    if (d.dispatchedQty <= 0) continue;
    if (d.dispatchedQty > Number(line.requestedQty) + 0.001) {
      throw new TransferError(
        `Dispatched qty ${d.dispatchedQty} exceeds requested ${Number(line.requestedQty)}`
      );
    }

    // Snapshot source WAC BEFORE the outflow posts, so receive can
    // carry it forward. This preserves the source's landed cost across
    // branches whose WAC differs due to purchase timing.
    const sourceBal = await tx.inventoryBalance.findUnique({
      where: {
        locationId_productVariantId: {
          locationId: transfer.sourceLocationId,
          productVariantId: line.productVariantId,
        },
      },
      select: { averageCost: true },
    });
    const sourceAverageCost = sourceBal ? Number(sourceBal.averageCost) : 0;

    await postStockMovement(tx, {
      businessId,
      locationId: transfer.sourceLocationId,
      productVariantId: line.productVariantId,
      movementType: "transfer_out",
      quantityDelta: -d.dispatchedQty,
      referenceType: "stock_transfer",
      referenceId: transfer.id,
      userId,
      notes: `Transfer ${transfer.transferNumber} out`,
    });

    await tx.stockTransferLine.update({
      where: { id: d.lineId },
      data: {
        dispatchedQty: dec(d.dispatchedQty),
        sourceAverageCost: dec(sourceAverageCost),
      },
    });
  }

  // Update transfer header
  const updated = await tx.stockTransfer.update({
    where: { id: transfer.id },
    data: {
      status: "dispatched",
      dispatchedBy: userId,
      dispatchedAt: new Date(),
    },
  });

  await tx.idempotencyKey.update({
    where: { key: idempotencyKey },
    data: { resultRef: transfer.id },
  });

  return {
    transferId: updated.id,
    status: updated.status,
    idempotentReplay: false,
  };
}

// ─────────────────────────────────────────────────
// RECEIVE (partial allowed)
// ─────────────────────────────────────────────────
export type ReceiveTransferParams = {
  businessId: string;
  transferId: string;
  userId: string;
  idempotencyKey: string;
  receiptNumber: string;
  notes?: string;
  lines: { transferLineId: string; acceptedQty: number; damagedQty: number; notes?: string }[];
};

export async function receiveTransfer(
  tx: Prisma.TransactionClient,
  params: ReceiveTransferParams
) {
  const { businessId, transferId, userId, idempotencyKey, receiptNumber, notes, lines } = params;

  const inserted = await tx.$executeRaw`
    INSERT INTO "idempotency_keys" ("key", "scope", "userId", "createdAt")
    VALUES (${idempotencyKey}, 'transfer_receive', ${userId}, NOW())
    ON CONFLICT ("key") DO NOTHING
  `;
  if (inserted === 0) {
    const existing = await tx.idempotencyKey.findUnique({ where: { key: idempotencyKey } });
    if (existing?.resultRef) {
      return { receiptId: existing.resultRef, idempotentReplay: true };
    }
    throw new TransferError("Duplicate request in progress", 409);
  }

  const transfer = await tx.stockTransfer.findFirst({
    where: { id: transferId, businessId },
    include: { lines: true },
  });
  if (!transfer) throw new TransferError("Transfer not found", 404);
  if (transfer.status !== "dispatched" && transfer.status !== "partially_received") {
    throw new TransferError(`Transfer must be dispatched to receive (current: ${transfer.status})`);
  }

  const lineMap = new Map(transfer.lines.map((l) => [l.id, l]));
  const acceptedAny = lines.some((l) => l.acceptedQty > 0 || l.damagedQty > 0);
  if (!acceptedAny) throw new TransferError("No received quantities");

  // Create receipt header
  const receipt = await tx.transferReceipt.create({
    data: {
      transferId: transfer.id,
      receiptNumber,
      receivedBy: userId,
      notes: notes || null,
    },
  });

  // Create receipt lines + update transfer lines + post stock movements
  for (const l of lines) {
    const tLine = lineMap.get(l.transferLineId);
    if (!tLine) throw new TransferError(`Line ${l.transferLineId} not found`);

    const dispatched = Number(tLine.dispatchedQty);
    const alreadyReceived = Number(tLine.receivedQty);
    const total = l.acceptedQty + l.damagedQty;
    if (total + alreadyReceived > dispatched + 0.001) {
      throw new TransferError(
        `Received total ${total + alreadyReceived} exceeds dispatched ${dispatched} for line ${tLine.id}`
      );
    }

    // Create receipt line record
    await tx.transferReceiptLine.create({
      data: {
        receiptId: receipt.id,
        transferLineId: l.transferLineId,
        acceptedQty: dec(l.acceptedQty),
        damagedQty: dec(l.damagedQty),
        notes: l.notes || null,
      },
    });

    // Only accepted qty hits destination on-hand. Carry source's
    // averageCost as the inbound unitCost so WAC reflects true landed
    // cost, not destination's pre-existing blend.
    if (l.acceptedQty > 0) {
      await postStockMovement(tx, {
        businessId,
        locationId: transfer.destinationLocationId,
        productVariantId: tLine.productVariantId,
        movementType: "transfer_in",
        quantityDelta: l.acceptedQty,
        unitCost: tLine.sourceAverageCost ? Number(tLine.sourceAverageCost) : null,
        referenceType: "stock_transfer",
        referenceId: transfer.id,
        userId,
        notes: `Transfer ${transfer.transferNumber} in · receipt ${receiptNumber}`,
      });
    }

    // Damaged qty: post to damaged bucket via adjustment movement at destination
    if (l.damagedQty > 0) {
      await postStockMovement(tx, {
        businessId,
        locationId: transfer.destinationLocationId,
        productVariantId: tLine.productVariantId,
        movementType: "damage",
        quantityDelta: l.damagedQty,
        referenceType: "stock_transfer",
        referenceId: transfer.id,
        userId,
        notes: `Damaged in transit · ${transfer.transferNumber}`,
      });
      // Immediately post off to keep on-hand truthful
      await postStockMovement(tx, {
        businessId,
        locationId: transfer.destinationLocationId,
        productVariantId: tLine.productVariantId,
        movementType: "adjustment",
        quantityDelta: -l.damagedQty,
        referenceType: "stock_transfer",
        referenceId: transfer.id,
        userId,
        notes: `Write-off damaged · ${transfer.transferNumber}`,
      });
    }

    // Update transfer line
    const newReceived = round2(alreadyReceived + l.acceptedQty);
    const newDiscrepancy = round2(dispatched - newReceived);
    await tx.stockTransferLine.update({
      where: { id: l.transferLineId },
      data: {
        receivedQty: dec(newReceived),
        discrepancyQty: dec(Math.max(0, newDiscrepancy)),
      },
    });
  }

  // Determine new transfer status
  const refreshed = await tx.stockTransferLine.findMany({ where: { transferId: transfer.id } });
  const allFullyReceived = refreshed.every(
    (l) => Number(l.receivedQty) + 0.001 >= Number(l.dispatchedQty)
  );
  const anyReceived = refreshed.some((l) => Number(l.receivedQty) > 0);
  const anyDispatched = refreshed.some((l) => Number(l.dispatchedQty) > 0);

  let newStatus = transfer.status;
  if (allFullyReceived && anyDispatched) newStatus = "received";
  else if (anyReceived) newStatus = "partially_received";

  await tx.stockTransfer.update({
    where: { id: transfer.id },
    data: {
      status: newStatus,
      receivedBy: userId,
      receivedAt: new Date(),
    },
  });

  await tx.idempotencyKey.update({
    where: { key: idempotencyKey },
    data: { resultRef: receipt.id },
  });

  return { receiptId: receipt.id, status: newStatus, idempotentReplay: false };
}

// ─────────────────────────────────────────────────
// RESOLVE DISCREPANCY
//   outcome: subsequent_receipt | damage | loss_adjustment
// ─────────────────────────────────────────────────
export type ResolveDiscrepancyParams = {
  businessId: string;
  transferId: string;
  userId: string;
  outcome: "subsequent_receipt" | "damage" | "loss_adjustment";
  reason: string;
  lines?: { transferLineId: string; qty: number }[];
};

export async function resolveDiscrepancy(
  tx: Prisma.TransactionClient,
  params: ResolveDiscrepancyParams
) {
  const { businessId, transferId, userId, outcome, reason, lines } = params;

  const transfer = await tx.stockTransfer.findFirst({
    where: { id: transferId, businessId },
    include: { lines: true },
  });
  if (!transfer) throw new TransferError("Transfer not found", 404);
  if (!["dispatched", "partially_received", "discrepancy"].includes(transfer.status)) {
    throw new TransferError(`Cannot resolve discrepancy in status ${transfer.status}`);
  }

  const totals = transfer.lines.map((l) => ({
    line: l,
    outstanding: round2(Number(l.dispatchedQty) - Number(l.receivedQty)),
  }));
  const totalOutstanding = totals.reduce((s, t) => s + t.outstanding, 0);
  if (totalOutstanding <= 0) {
    throw new TransferError("No outstanding quantities to resolve");
  }

  if (outcome === "subsequent_receipt") {
    // Act like a receive but for the remaining quantity, using provided lines
    if (!lines || lines.length === 0) {
      throw new TransferError("subsequent_receipt requires lines with quantities");
    }
    const receiptNumber = `TRN-${transfer.transferNumber}-R2`;
    const receipt = await tx.transferReceipt.create({
      data: {
        transferId: transfer.id,
        receiptNumber,
        receivedBy: userId,
        notes: `Discrepancy resolution: ${reason}`,
      },
    });

    for (const l of lines) {
      const tLine = totals.find((t) => t.line.id === l.transferLineId);
      if (!tLine) throw new TransferError(`Line ${l.transferLineId} not in transfer`);
      if (l.qty > tLine.outstanding + 0.001) {
        throw new TransferError(`Qty ${l.qty} exceeds outstanding ${tLine.outstanding}`);
      }
      await tx.transferReceiptLine.create({
        data: {
          receiptId: receipt.id,
          transferLineId: l.transferLineId,
          acceptedQty: dec(l.qty),
          damagedQty: dec(0),
        },
      });
      await postStockMovement(tx, {
        businessId,
        locationId: transfer.destinationLocationId,
        productVariantId: tLine.line.productVariantId,
        movementType: "transfer_in",
        quantityDelta: l.qty,
        unitCost: tLine.line.sourceAverageCost ? Number(tLine.line.sourceAverageCost) : null,
        referenceType: "stock_transfer",
        referenceId: transfer.id,
        userId,
        notes: `Discrepancy resolved · ${transfer.transferNumber}`,
      });
      const newReceived = round2(Number(tLine.line.receivedQty) + l.qty);
      await tx.stockTransferLine.update({
        where: { id: l.transferLineId },
        data: {
          receivedQty: dec(newReceived),
          discrepancyQty: dec(Math.max(0, Number(tLine.line.dispatchedQty) - newReceived)),
        },
      });
    }

    // Refresh status
    const refreshed = await tx.stockTransferLine.findMany({ where: { transferId: transfer.id } });
    const allOk = refreshed.every((l) => Number(l.receivedQty) + 0.001 >= Number(l.dispatchedQty));
    await tx.stockTransfer.update({
      where: { id: transfer.id },
      data: { status: allOk ? "received" : "partially_received" },
    });
    return { success: true, status: allOk ? "received" : "partially_received" };
  }

  // damage / loss_adjustment: the missing qty is written off at SOURCE (it never arrived)
  // We create a damage/adjustment movement at the source side that zeroes the outstanding
  for (const t of totals) {
    if (t.outstanding <= 0) continue;
    await postStockMovement(tx, {
      businessId,
      locationId: transfer.sourceLocationId,
      productVariantId: t.line.productVariantId,
      movementType: outcome === "damage" ? "damage" : "adjustment",
      quantityDelta: t.outstanding, // put it back temporarily so we can adjust it out cleanly
      referenceType: "stock_transfer_resolution",
      referenceId: transfer.id,
      userId,
      notes: `Discrepancy resolution (${outcome}): ${reason}`,
    });
    await postStockMovement(tx, {
      businessId,
      locationId: transfer.sourceLocationId,
      productVariantId: t.line.productVariantId,
      movementType: "adjustment",
      quantityDelta: -t.outstanding,
      referenceType: "stock_transfer_resolution",
      referenceId: transfer.id,
      userId,
      notes: `Write-off on source · ${transfer.transferNumber}`,
    });
    await tx.stockTransferLine.update({
      where: { id: t.line.id },
      data: {
        discrepancyQty: dec(0),
        notes: `${t.line.notes ?? ""}\nResolved as ${outcome}: ${reason}`.trim(),
      },
    });
  }

  await tx.stockTransfer.update({
    where: { id: transfer.id },
    data: { status: "received" },
  });

  return { success: true, status: "received" };
}
