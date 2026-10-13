import { NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { getAuthContext, requirePermission } from "@/lib/rbac";
import { ok, fail, handleError } from "@/lib/api";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "inventory.view");
    const { id } = await params;

    const t = await prisma.stockTransfer.findFirst({
      where: { id, businessId: ctx.session.businessId },
      include: {
        sourceLocation: { select: { id: true, name: true, code: true } },
        destinationLocation: { select: { id: true, name: true, code: true } },
        requestedByUser: { select: { name: true } },
        approvedByUser: { select: { name: true } },
        dispatchedByUser: { select: { name: true } },
        receivedByUser: { select: { name: true } },
        lines: {
          include: {
            productVariant: {
              select: { sku: true, baseUnit: true, product: { select: { name: true } } },
            },
          },
        },
        receipts: {
          include: { receivedByUser: { select: { name: true } }, lines: true },
          orderBy: { receivedAt: "asc" },
        },
      },
    });
    if (!t) return fail("Transfer not found", 404);

    return ok({
      id: t.id,
      transferNumber: t.transferNumber,
      status: t.status,
      notes: t.notes,
      source: t.sourceLocation,
      destination: t.destinationLocation,
      requestedBy: t.requestedByUser.name,
      approvedBy: t.approvedByUser?.name ?? null,
      dispatchedBy: t.dispatchedByUser?.name ?? null,
      receivedBy: t.receivedByUser?.name ?? null,
      createdAt: t.createdAt,
      approvedAt: t.approvedAt,
      dispatchedAt: t.dispatchedAt,
      receivedAt: t.receivedAt,
      lines: t.lines.map((l) => ({
        id: l.id,
        variantId: l.productVariantId,
        productName: l.productVariant.product.name,
        sku: l.productVariant.sku,
        baseUnit: l.productVariant.baseUnit,
        requestedQty: Number(l.requestedQty),
        dispatchedQty: Number(l.dispatchedQty),
        receivedQty: Number(l.receivedQty),
        discrepancyQty: Number(l.discrepancyQty),
      })),
      receipts: t.receipts.map((r) => ({
        id: r.id,
        receiptNumber: r.receiptNumber,
        receivedBy: r.receivedByUser.name,
        receivedAt: r.receivedAt,
        lines: r.lines.map((rl) => ({
          transferLineId: rl.transferLineId,
          acceptedQty: Number(rl.acceptedQty),
          damagedQty: Number(rl.damagedQty),
        })),
      })),
    });
  } catch (e) {
    return handleError(e);
  }
}
