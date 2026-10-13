import { NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { getAuthContext, requirePermission } from "@/lib/rbac";
import { computeShiftBreakdown } from "@/lib/shifts";
import { ok, fail, handleError } from "@/lib/api";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "shift.view");
    const { id } = await params;

    const shift = await prisma.cashierShift.findFirst({
      where: { id, businessId: ctx.session.businessId },
      include: {
        location: { select: { id: true, name: true, code: true } },
        cashier: { select: { id: true, name: true } },
        reviewedByUser: { select: { name: true } },
      },
    });
    if (!shift) return fail("Shift not found", 404);

    const breakdown = await computeShiftBreakdown(prisma, shift);

    return ok({
      id: shift.id,
      shiftNumber: shift.shiftNumber,
      status: shift.status,
      location: shift.location,
      cashier: shift.cashier,
      openingCash: Number(shift.openingCash),
      expectedClosingCash: shift.expectedClosingCash ? Number(shift.expectedClosingCash) : null,
      actualClosingCash: shift.actualClosingCash ? Number(shift.actualClosingCash) : null,
      variance: shift.variance ? Number(shift.variance) : null,
      openedAt: shift.openedAt,
      closedAt: shift.closedAt,
      openNotes: shift.openNotes,
      closeNotes: shift.closeNotes,
      reviewedAt: shift.reviewedAt,
      reviewedBy: shift.reviewedByUser?.name ?? null,
      reviewAction: shift.reviewAction,
      reviewNotes: shift.reviewNotes,
      breakdown,
    });
  } catch (e) {
    return handleError(e);
  }
}
