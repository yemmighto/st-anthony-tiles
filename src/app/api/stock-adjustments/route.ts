import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getAuthContext, requirePermission } from "@/lib/rbac";
import { postManualAdjustment, StockCountError } from "@/lib/stock-counts";
import { writeAudit } from "@/lib/audit";
import { created, fail, handleError } from "@/lib/api";

const schema = z.object({
  locationId: z.string().uuid(),
  productVariantId: z.string().uuid(),
  quantityDelta: z.coerce.number().refine((v) => v !== 0, "Must be non-zero"),
  reason: z.string().min(3),
  allowNegative: z.boolean().optional(),
});

export async function POST(req: NextRequest) {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "inventory.adjust");
    const input = schema.parse(await req.json());

    if (!ctx.locationIds.includes(input.locationId)) {
      return fail("No access to this branch", 403);
    }

    const variant = await prisma.productVariant.findFirst({
      where: {
        id: input.productVariantId,
        product: { businessId: ctx.session.businessId },
      },
      select: { id: true, sku: true },
    });
    if (!variant) return fail("Product variant not found", 404);

    try {
      const result = await prisma.$transaction(
        async (tx) =>
          postManualAdjustment(tx, {
            businessId: ctx.session.businessId,
            locationId: input.locationId,
            productVariantId: input.productVariantId,
            quantityDelta: input.quantityDelta,
            reason: input.reason,
            userId: ctx.session.userId,
            allowNegative: input.allowNegative,
          }),
        { isolationLevel: "Serializable" }
      );

      await writeAudit({
        businessId: ctx.session.businessId,
        userId: ctx.session.userId,
        action: "stock_adjustment.create",
        entityType: "StockMovement",
        entityId: result.movementId,
        afterData: {
          variantId: input.productVariantId,
          delta: input.quantityDelta,
          reason: input.reason,
        },
        reason: input.reason,
      });

      return created({
        movementId: result.movementId,
        beforeQty: result.beforeQty,
        afterQty: result.afterQty,
      });
    } catch (e) {
      if (e instanceof StockCountError) return fail(e.message, e.status);
      throw e;
    }
  } catch (e) {
    return handleError(e);
  }
}
