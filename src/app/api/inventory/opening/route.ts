import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getAuthContext, requirePermission } from "@/lib/rbac";
import { postStockMovement } from "@/lib/inventory";
import { ok, fail, handleError } from "@/lib/api";

const schema = z.object({
  locationId: z.string().uuid(),
  productVariantId: z.string().uuid(),
  quantity: z.coerce.number().positive("Quantity must be greater than zero"),
  notes: z.string().optional(),
});

export async function POST(req: NextRequest) {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "inventory.adjust");

    const input = schema.parse(await req.json());

    // Branch access check
    if (!ctx.locationIds.includes(input.locationId)) {
      return fail("You don't have access to this branch", 403);
    }

    // Verify variant belongs to business
    const variant = await prisma.productVariant.findFirst({
      where: {
        id: input.productVariantId,
        product: { businessId: ctx.session.businessId },
      },
      select: { id: true, sku: true, piecesPerCarton: true, purchaseCost: true },
    });
    if (!variant) return fail("Product variant not found", 404);

    // Landed unit cost for WAC — per-piece for piece-tracked variants,
    // per-base-unit for legacy. Without this, postStockMovement leaves
    // averageCost = 0 for every opening load.
    const unitCost =
      variant.purchaseCost != null
        ? (variant.piecesPerCarton != null && variant.piecesPerCarton > 0
            ? Number(variant.purchaseCost) / variant.piecesPerCarton
            : Number(variant.purchaseCost))
        : null;

    const result = await prisma.$transaction(async (tx) =>
      postStockMovement(tx, {
        businessId: ctx.session.businessId,
        locationId: input.locationId,
        productVariantId: input.productVariantId,
        movementType: "opening",
        quantityDelta: input.quantity,
        referenceType: "opening",
        userId: ctx.session.userId,
        notes: input.notes,
        unitCost,
      })
    );

    return ok({
      movementId: result.movementId,
      beforeQty: result.beforeQty,
      afterQty: result.afterQty,
    });
  } catch (e) {
    return handleError(e);
  }
}
