import { NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { getAuthContext, requirePermission } from "@/lib/rbac";
import { ok, fail, handleError } from "@/lib/api";

export async function GET(req: NextRequest) {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "sales.create");

    const sp = req.nextUrl.searchParams;
    const locationId = sp.get("locationId");
    const q = sp.get("q")?.trim() || "";

    if (!locationId) return fail("locationId required", 400);
    if (!ctx.locationIds.includes(locationId)) return fail("No access to this branch", 403);

    const variants = await prisma.productVariant.findMany({
      where: {
        product: { businessId: ctx.session.businessId, status: "active" },
        status: "active",
        ...(q.length >= 1
          ? {
              OR: [
                { sku: { contains: q, mode: "insensitive" } },
                { colour: { contains: q, mode: "insensitive" } },
                { size: { contains: q, mode: "insensitive" } },
                { product: { name: { contains: q, mode: "insensitive" } } },
              ],
            }
          : {}),
      },
      include: {
        product: { select: { name: true, categoryId: true, brandId: true } },
        inventoryBalances: {
          where: { locationId },
          select: { onHandQty: true, reservedQty: true },
        },
      },
take: q.length >= 1 ? 30 : 200,
      orderBy: [{ product: { name: "asc" } }, { sku: "asc" }],
    });

    return ok(
      variants.map((v) => {
        const bal = v.inventoryBalances[0];
        const onHand = bal ? Number(bal.onHandQty) : 0;
        const reserved = bal ? Number(bal.reservedQty) : 0;
        return {
          id: v.id,
          sku: v.sku,
          colour: v.colour,
          size: v.size,
          design: v.design,
          baseUnit: v.baseUnit,
          piecesPerCarton: v.piecesPerCarton ?? null,
          imageUrl: v.imageUrl,
          retailPrice: v.retailPrice ? Number(v.retailPrice) : null,
          wholesalePrice: v.wholesalePrice ? Number(v.wholesalePrice) : null,
          minPrice: v.minPrice ? Number(v.minPrice) : null,
          product: v.product,
          stock: { onHand, reserved, available: onHand - reserved },
        };
      })
    );
  } catch (e) {
    return handleError(e);
  }
}
