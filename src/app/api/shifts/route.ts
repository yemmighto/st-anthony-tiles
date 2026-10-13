import { NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { getAuthContext, requirePermission } from "@/lib/rbac";
import { ok, handleError } from "@/lib/api";

export async function GET(req: NextRequest) {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "shift.view");

    const sp = req.nextUrl.searchParams;
    const locationId = sp.get("locationId") || undefined;
    const status = sp.get("status") || undefined;
    const cashierId = sp.get("cashierId") || undefined;
    const from = sp.get("from") || undefined;
    const to = sp.get("to") || undefined;

    if (locationId && !ctx.locationIds.includes(locationId)) return ok([]);
    const locationFilter = locationId ? [locationId] : ctx.locationIds;

    const shifts = await prisma.cashierShift.findMany({
      where: {
        businessId: ctx.session.businessId,
        locationId: { in: locationFilter },
        ...(status ? { status } : {}),
        ...(cashierId ? { cashierId } : {}),
        ...(from || to
          ? {
              openedAt: {
                ...(from ? { gte: new Date(from) } : {}),
                ...(to ? { lte: new Date(to) } : {}),
              },
            }
          : {}),
      },
      include: {
        location: { select: { id: true, name: true, code: true } },
        cashier: { select: { id: true, name: true } },
        reviewedByUser: { select: { name: true } },
      },
      orderBy: { openedAt: "desc" },
      take: 200,
    });

    return ok(
      shifts.map((s) => ({
        id: s.id,
        shiftNumber: s.shiftNumber,
        status: s.status,
        location: s.location,
        cashier: s.cashier,
        openingCash: Number(s.openingCash),
        expectedClosingCash: s.expectedClosingCash ? Number(s.expectedClosingCash) : null,
        actualClosingCash: s.actualClosingCash ? Number(s.actualClosingCash) : null,
        variance: s.variance ? Number(s.variance) : null,
        openedAt: s.openedAt,
        closedAt: s.closedAt,
        reviewedAt: s.reviewedAt,
        reviewedBy: s.reviewedByUser?.name ?? null,
        reviewAction: s.reviewAction,
      }))
    );
  } catch (e) {
    return handleError(e);
  }
}
