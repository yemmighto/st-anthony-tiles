import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getAuthContext, requirePermission } from "@/lib/rbac";
import { reviewShift, ShiftError } from "@/lib/shifts";
import { writeAudit } from "@/lib/audit";
import { ok, fail, handleError } from "@/lib/api";

const schema = z.object({
  action: z.enum(["approve", "reject"]),
  notes: z.string().optional(),
});

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "shift.review");
    const { id } = await params;
    const input = schema.parse(await req.json());

    try {
      const shift = await prisma.$transaction(async (tx) =>
        reviewShift(tx, {
          businessId: ctx.session.businessId,
          shiftId: id,
          userId: ctx.session.userId,
          action: input.action,
          notes: input.notes,
        })
      );

      await writeAudit({
        businessId: ctx.session.businessId,
        userId: ctx.session.userId,
        action: `shift.review.${input.action}`,
        entityType: "CashierShift",
        entityId: id,
        afterData: { action: input.action, notes: input.notes },
      });

      return ok({ id: shift.id, status: shift.status });
    } catch (e) {
      if (e instanceof ShiftError) return fail(e.message, e.status);
      throw e;
    }
  } catch (e) {
    return handleError(e);
  }
}
