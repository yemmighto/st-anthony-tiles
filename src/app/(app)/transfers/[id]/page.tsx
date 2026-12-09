import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requirePagePermission } from "@/lib/rbac-server";
import TransferDetailClient from "./transfer-detail-client";

export default async function TransferDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requirePagePermission("inventory.view");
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
            select: {
              sku: true,
              baseUnit: true,
              piecesPerCarton: true,
              product: { select: { name: true } },
            },
          },
        },
      },
      receipts: {
        include: { receivedByUser: { select: { name: true } } },
        orderBy: { receivedAt: "asc" },
      },
    },
  });
  if (!t) notFound();

  return (
    <TransferDetailClient
      transfer={{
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
        createdAt: t.createdAt.toISOString(),
        approvedAt: t.approvedAt?.toISOString() ?? null,
        dispatchedAt: t.dispatchedAt?.toISOString() ?? null,
        receivedAt: t.receivedAt?.toISOString() ?? null,
      }}
      lines={t.lines.map((l) => ({
        id: l.id,
        productName: l.productVariant.product.name,
        sku: l.productVariant.sku,
        baseUnit: l.productVariant.baseUnit,
        piecesPerCarton: l.productVariant.piecesPerCarton,
        piecesPerCartonSnap: l.piecesPerCartonSnap,
        requestedQty: Number(l.requestedQty),
        dispatchedQty: Number(l.dispatchedQty),
        receivedQty: Number(l.receivedQty),
        discrepancyQty: Number(l.discrepancyQty),
      }))}
      receipts={t.receipts.map((r) => ({
        id: r.id,
        receiptNumber: r.receiptNumber,
        receivedBy: r.receivedByUser.name,
        receivedAt: r.receivedAt.toISOString(),
      }))}
      canApprove={ctx.permissions.has("inventory.adjust")}
      canDispatch={
        ctx.permissions.has("transfer.dispatch") && ctx.locationIds.includes(t.sourceLocationId)
      }
      canReceive={
        ctx.permissions.has("transfer.receive") && ctx.locationIds.includes(t.destinationLocationId)
      }
      canResolve={ctx.permissions.has("inventory.adjust")}
    />
  );
}
