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
    const variantId = sp.get("variantId") || undefined;
    const movementType = sp.get("movementType") || undefined;
    const q = sp.get("q")?.trim() || "";
    const from = sp.get("from") || undefined;
    const to = sp.get("to") || undefined;

    if (locationId && !ctx.locationIds.includes(locationId)) {
      return ok([]);
    }
    const allowedLocationIds = locationId ? [locationId] : ctx.locationIds;

    const movements = await prisma.stockMovement.findMany({
      where: {
        businessId: ctx.session.businessId,
        locationId: { in: allowedLocationIds },
        ...(variantId ? { productVariantId: variantId } : {}),
        ...(movementType ? { movementType } : {}),
        ...(from || to
          ? {
              createdAt: {
                ...(from ? { gte: new Date(from) } : {}),
                ...(to ? { lte: new Date(to) } : {}),
              },
            }
          : {}),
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
            sku: true,
            baseUnit: true,
            piecesPerCarton: true,
            product: { select: { name: true } },
          },
        },
        user: { select: { name: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 300,
    });

    return ok(
      movements.map((m) => ({
        id: m.id,
        createdAt: m.createdAt,
        movementType: m.movementType,
        quantityDelta: Number(m.quantityDelta),
        beforeQty: Number(m.beforeQty),
        afterQty: Number(m.afterQty),
        referenceType: m.referenceType,
        referenceId: m.referenceId,
        notes: m.notes,
        location: m.location,
        variant: {
          sku: m.productVariant.sku,
          baseUnit: m.productVariant.baseUnit,
          piecesPerCarton: m.productVariant.piecesPerCarton,
          product: m.productVariant.product,
        },
        user: m.user,
      }))
    );
  } catch (e) {
    return handleError(e);
  }
}
