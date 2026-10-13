import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getAuthContext, requirePermission } from "@/lib/rbac";
import { closeShift, ShiftError } from "@/lib/shifts";
import { writeAudit } from "@/lib/audit";
import { notifyShiftVariance } from "@/lib/notification-hooks";
import { ok, fail, handleError } from "@/lib/api";

const schema = z.object({
  actualCash: z.coerce.number().nonnegative(),
  notes: z.string().optional(),
});

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "shift.close");
    const { id } = await params;
    const input = schema.parse(await req.json());

    try {
      const result = await prisma.$transaction(async (tx) =>
        closeShift(tx, {
          businessId: ctx.session.businessId,
          shiftId: id,
          userId: ctx.session.userId,
          actualCash: input.actualCash,
          notes: input.notes,
        })
      );

      // Notify managers if there's a variance
      if (Math.abs(result.variance) > 0.01) {
        try {
          const shift = await prisma.cashierShift.findUnique({
            where: { id },
            include: {
              location: { select: { id: true } },
              cashier: { select: { name: true } },
            },
          });
          if (shift) {
            await notifyShiftVariance(prisma, {
              businessId: ctx.session.businessId,
              locationId: shift.locationId,
              shiftId: id,
              shiftNumber: shift.shiftNumber,
              cashierName: shift.cashier.name,
              variance: result.variance,
            });
          }
        } catch (e) {
          console.error("[notifications] shift variance hook failed:", e);
        }
      }

      await writeAudit({
        businessId: ctx.session.businessId,
        userId: ctx.session.userId,
        action: "shift.close",
        entityType: "CashierShift",
        entityId: id,
        afterData: {
          actualCash: input.actualCash,
          expected: result.breakdown.expected,
          variance: result.variance,
        },
      });

      return ok({
        id: result.shift.id,
        status: result.shift.status,
        expected: result.breakdown.expected,
        actual: input.actualCash,
        variance: result.variance,
      });
    } catch (e) {
      if (e instanceof ShiftError) return fail(e.message, e.status);
      throw e;
    }
  } catch (e) {
    return handleError(e);
  }
}
