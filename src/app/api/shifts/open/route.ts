import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getAuthContext, requirePermission } from "@/lib/rbac";
import { openShift, ShiftError } from "@/lib/shifts";
import { writeAudit } from "@/lib/audit";
import { created, fail, handleError } from "@/lib/api";

const schema = z.object({
  locationId: z.string().uuid(),
  openingCash: z.coerce.number().nonnegative(),
  notes: z.string().optional(),
});

export async function POST(req: NextRequest) {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "shift.open");
    const input = schema.parse(await req.json());

    if (!ctx.locationIds.includes(input.locationId)) {
      return fail("No access to this branch", 403);
    }

    try {
      const shift = await prisma.$transaction(async (tx) =>
        openShift(tx, {
          businessId: ctx.session.businessId,
          locationId: input.locationId,
          cashierId: ctx.session.userId,
          openingCash: input.openingCash,
          notes: input.notes,
        })
      );

      await writeAudit({
        businessId: ctx.session.businessId,
        userId: ctx.session.userId,
        action: "shift.open",
        entityType: "CashierShift",
        entityId: shift.id,
        afterData: { shiftNumber: shift.shiftNumber, openingCash: input.openingCash },
      });

      return created({ id: shift.id, shiftNumber: shift.shiftNumber });
    } catch (e) {
      if (e instanceof ShiftError) return fail(e.message, e.status);
      throw e;
    }
  } catch (e) {
    return handleError(e);
  }
}
