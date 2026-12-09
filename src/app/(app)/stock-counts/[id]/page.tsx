import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requirePagePermission } from "@/lib/rbac-server";
import StockCountDetailClient from "./stock-count-detail-client";

export default async function StockCountDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const ctx = await requirePagePermission("inventory.view");
  const { id } = await params;

  const count = await prisma.stockCount.findFirst({
    where: { id, businessId: ctx.session.businessId },
    include: {
      location: { select: { id: true, name: true, code: true } },
      createdByUser: { select: { name: true } },
      approvedByUser: { select: { name: true } },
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
        orderBy: { productVariant: { sku: "asc" } },
      },
    },
  });
  if (!count) notFound();

  const hasAccess = ctx.locationIds.includes(count.locationId);
  if (!hasAccess) notFound();

  const totalVarianceValue = count.lines.reduce((s, l) => {
    return s + Math.abs(Number(l.differenceQty));
  }, 0);

  const nonZeroLines = count.lines.filter(
    (l) => Math.abs(Number(l.differenceQty)) > 0.001
  ).length;

  const canEdit = count.status === "draft" && ctx.permissions.has("stock.count");
  const canSubmit = count.status === "draft" && ctx.permissions.has("stock.count");
  const canApprove =
    count.status === "submitted" && ctx.permissions.has("inventory.adjust");

  return (
    <StockCountDetailClient
      count={{
        id: count.id,
        reference: count.reference,
        status: count.status,
        notes: count.notes,
        rejectReason: count.rejectReason,
        createdAt: count.createdAt.toISOString(),
        submittedAt: count.submittedAt?.toISOString() ?? null,
        approvedAt: count.approvedAt?.toISOString() ?? null,
        location: {
          id: count.location.id,
          name: count.location.name,
          code: count.location.code,
        },
        createdBy: count.createdByUser.name,
        approvedBy: count.approvedByUser?.name ?? null,
        totalVarianceUnits: totalVarianceValue,
        nonZeroLines,
        linesCount: count.lines.length,
        lines: count.lines.map((l) => ({
          id: l.id,
          variantId: l.productVariantId,
          productName: l.productVariant.product.name,
          sku: l.productVariant.sku,
          baseUnit: l.productVariant.baseUnit,
          piecesPerCarton: l.productVariant.piecesPerCarton,
          systemQty: Number(l.systemQty),
          countedQty: Number(l.countedQty),
          differenceQty: Number(l.differenceQty),
          notes: l.notes,
        })),
      }}
      canEdit={canEdit}
      canSubmit={canSubmit}
      canApprove={canApprove}
    />
  );
}
