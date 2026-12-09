import { NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { getAuthContext, requirePermission } from "@/lib/rbac";
import { ok, handleError } from "@/lib/api";

export async function GET(req: NextRequest) {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "inventory.view");

    const sp = req.nextUrl.searchParams;
    const locationId = sp.get("locationId") || undefined;
    const q = sp.get("q")?.trim() || "";
    const variantId = sp.get("variantId") || undefined;
    const lowOnly = sp.get("lowOnly") === "true";

    // Enforce branch access
    if (locationId && !ctx.locationIds.includes(locationId)) {
      return ok([]);
    }

    // Restrict to locations the user can access
    const allowedLocationIds = locationId ? [locationId] : ctx.locationIds;

    const balances = await prisma.inventoryBalance.findMany({
      where: {
        locationId: { in: allowedLocationIds },
        location: { businessId: ctx.session.businessId },  // defense-in-depth
        ...(variantId ? { productVariantId: variantId } : {}),
        ...(q
          ? {
              productVariant: {
                OR: [
                  { sku: { contains: q, mode: "insensitive" } },
                  { product: { name: { contains: q, mode: "insensitive" } } },
                ],
              },
            }
          : {}),
      },
      include: {
        location: { select: { id: true, name: true, code: true } },
        productVariant: {
          select: {
            id: true,
            sku: true,
            colour: true,
            size: true,
            baseUnit: true,
            piecesPerCarton: true,
            reorderLevel: true,
            retailPrice: true,
            product: { select: { id: true, name: true } },
          },
        },
      },
      orderBy: [{ location: { name: "asc" } }, { productVariant: { sku: "asc" } }],
      take: 500,
    });

    const rows = balances
      .map((b) => {
        const onHand = Number(b.onHandQty);
        const reserved = Number(b.reservedQty);
        const damaged = Number(b.damagedQty);
        const reorderLevel = b.productVariant.reorderLevel ?? 0;
        const ppc = b.productVariant.piecesPerCarton ?? null;
        // reorderLevel is stored in CARTONS; onHand is in PIECES for
        // piece-tracked variants. Compare in the same unit.
        const reorderLevelInStockUnits =
          ppc != null && ppc > 0 ? reorderLevel * ppc : reorderLevel;
        return {
          id: b.id,
          location: b.location,
          variant: {
            id: b.productVariant.id,
            sku: b.productVariant.sku,
            colour: b.productVariant.colour,
            size: b.productVariant.size,
            baseUnit: b.productVariant.baseUnit,
            piecesPerCarton: ppc,
            reorderLevel,
            retailPrice: b.productVariant.retailPrice
              ? Number(b.productVariant.retailPrice)
              : null,
            product: b.productVariant.product,
          },
          onHand,
          reserved,
          damaged,
          available: onHand - reserved,
          low: onHand <= reorderLevelInStockUnits,
          updatedAt: b.updatedAt,
        };
      })
      .filter((r) => (lowOnly ? r.low : true));

    return ok(rows);
  } catch (e) {
    return handleError(e);
  }
}
