import { NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { getAuthContext, requirePermission } from "@/lib/rbac";
import { ok, handleError } from "@/lib/api";

export async function GET(req: NextRequest) {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "products.view");

    const q = req.nextUrl.searchParams.get("q")?.trim() || "";

    const variants = await prisma.productVariant.findMany({
      where: {
        product: { businessId: ctx.session.businessId },
        ...(q
          ? {
              OR: [
                { sku: { contains: q, mode: "insensitive" } },
                { product: { name: { contains: q, mode: "insensitive" } } },
              ],
            }
          : {}),
      },
      select: {
        id: true,
        sku: true,
        colour: true,
        size: true,
        baseUnit: true,
        piecesPerCarton: true,
        product: { select: { id: true, name: true } },
      },
      orderBy: { sku: "asc" },
      take: 50,
    });

    return ok(variants);
  } catch (e) {
    return handleError(e);
  }
}
