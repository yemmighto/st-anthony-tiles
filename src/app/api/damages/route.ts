import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getAuthContext, requirePermission } from "@/lib/rbac";
import { postDamage, StockCountError } from "@/lib/stock-counts";
import { writeAudit } from "@/lib/audit";
import { created, fail, handleError } from "@/lib/api";

const schema = z.object({
  locationId: z.string().uuid(),
  productVariantId: z.string().uuid(),
  quantity: z.coerce.number().positive(),
  reason: z.string().min(3),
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
          postDamage(tx, {
            businessId: ctx.session.businessId,
            locationId: input.locationId,
            productVariantId: input.productVariantId,
            quantity: input.quantity,
            reason: input.reason,
            userId: ctx.session.userId,
          }),
        { isolationLevel: "Serializable" }
      );

      await writeAudit({
        businessId: ctx.session.businessId,
        userId: ctx.session.userId,
        action: "damage.record",
        entityType: "StockMovement",
        entityId: input.productVariantId,
        afterData: {
          variantId: input.productVariantId,
          quantity: input.quantity,
          reason: input.reason,
        },
        reason: input.reason,
      });

      return created(result);
    } catch (e) {
      if (e instanceof StockCountError) return fail(e.message, e.status);
      throw e;
    }
  } catch (e) {
    return handleError(e);
  }
}
