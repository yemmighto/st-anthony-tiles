import { prisma } from "@/lib/db";
import { getAuthContext, requirePermission } from "@/lib/rbac";
import { computeShiftBreakdown } from "@/lib/shifts";
import { ok, handleError } from "@/lib/api";

export async function GET() {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "shift.view");

    const shift = await prisma.cashierShift.findFirst({
      where: { businessId: ctx.session.businessId, cashierId: ctx.session.userId, status: "open" },
      include: { location: { select: { id: true, name: true, code: true } } },
    });
    if (!shift) return ok({ shift: null });

    const breakdown = await computeShiftBreakdown(prisma, shift);

    return ok({
      shift: {
        id: shift.id,
        shiftNumber: shift.shiftNumber,
        location: shift.location,
        openingCash: Number(shift.openingCash),
        openedAt: shift.openedAt,
      },
      breakdown,
    });
  } catch (e) {
    return handleError(e);
  }
}
