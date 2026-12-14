import { NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { getAuthContext, requirePermission } from "@/lib/rbac";
import { ok, fail, handleError } from "@/lib/api";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "services.view");
    const { id } = await params;

    const trips = await prisma.trip.findMany({
      where: {
        businessId: ctx.session.businessId,
        relatedOrders: { some: { id } },
        status: { notIn: ["cancelled"] },
      },
      select: { id: true, tripNumber: true, status: true },
      orderBy: { createdAt: "asc" },
    });

    return ok({
      hasTrip: trips.length > 0,
      tripCount: trips.length,
      trips,
    });
  } catch (e) {
    return handleError(e);
  }
}
