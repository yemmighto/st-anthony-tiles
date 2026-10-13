import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getAuthContext, requirePermission } from "@/lib/rbac";
import { startStockCount, StockCountError } from "@/lib/stock-counts";
import { writeAudit } from "@/lib/audit";
import { ok, created, fail, handleError } from "@/lib/api";

export async function GET(req: NextRequest) {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "inventory.view");

    const sp = req.nextUrl.searchParams;
    const status = sp.get("status") || undefined;
    const locationId = sp.get("locationId") || undefined;

    if (locationId && !ctx.locationIds.includes(locationId)) return ok([]);
    const locationFilter = locationId ? [locationId] : ctx.locationIds;

    const counts = await prisma.stockCount.findMany({
      where: {
        businessId: ctx.session.businessId,
        locationId: { in: locationFilter },
        ...(status ? { status } : {}),
      },
      include: {
        location: { select: { id: true, name: true, code: true } },
        createdByUser: { select: { name: true } },
        approvedByUser: { select: { name: true } },
        _count: { select: { lines: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 200,
    });

    return ok(
      counts.map((c) => ({
        id: c.id,
        reference: c.reference,
        status: c.status,
        location: c.location,
        createdBy: c.createdByUser.name,
        approvedBy: c.approvedByUser?.name ?? null,
        linesCount: c._count.lines,
        createdAt: c.createdAt,
        submittedAt: c.submittedAt,
        approvedAt: c.approvedAt,
        rejectReason: c.rejectReason,
      }))
    );
  } catch (e) {
    return handleError(e);
  }
}

const createSchema = z.object({
  locationId: z.string().uuid(),
  notes: z.string().optional(),
  variantIds: z.array(z.string().uuid()).optional(),
});

export async function POST(req: NextRequest) {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "stock.count");

    const input = createSchema.parse(await req.json());

    if (!ctx.locationIds.includes(input.locationId)) {
      return fail("No access to this branch", 403);
    }

    try {
      const result = await prisma.$transaction(async (tx) =>
        startStockCount(tx, {
          businessId: ctx.session.businessId,
          locationId: input.locationId,
          userId: ctx.session.userId,
          notes: input.notes,
          variantIds: input.variantIds,
        })
      );

      await writeAudit({
        businessId: ctx.session.businessId,
        userId: ctx.session.userId,
        action: "stock_count.start",
        entityType: "StockCount",
        entityId: result.id,
        afterData: { reference: result.reference, locationId: input.locationId },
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
