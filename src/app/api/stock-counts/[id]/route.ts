import { NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { getAuthContext, requirePermission } from "@/lib/rbac";
import { ok, fail, handleError } from "@/lib/api";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "inventory.view");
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
    if (!count) return fail("Stock count not found", 404);

    return ok({
      id: count.id,
      reference: count.reference,
      status: count.status,
      notes: count.notes,
      rejectReason: count.rejectReason,
      createdAt: count.createdAt,
      submittedAt: count.submittedAt,
      approvedAt: count.approvedAt,
      location: count.location,
      createdBy: count.createdByUser.name,
      approvedBy: count.approvedByUser?.name ?? null,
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
    });
  } catch (e) {
    return handleError(e);
  }
}
