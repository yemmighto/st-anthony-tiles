import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getAuthContext, requirePermission } from "@/lib/rbac";
import { ok, fail, handleError } from "@/lib/api";
import { writeAudit } from "@/lib/audit";
import { recordTripPayment, TripError } from "@/lib/trips";

const paymentSchema = z.object({
  amount: z.coerce.number().positive(),
});

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "services.trip.edit");
    const { id } = await params;
    const input = paymentSchema.parse(await req.json());

    try {
      const result = await prisma.$transaction(async (tx) =>
        recordTripPayment(tx, {
          businessId: ctx.session.businessId,
          tripId: id,
          amount: input.amount,
        })
      );

      await writeAudit({
        businessId: ctx.session.businessId,
        userId: ctx.session.userId,
        action: "trip.payment_recorded",
        entityType: "Trip",
        entityId: id,
        afterData: {
          amount: input.amount,
          newPaidAmount: result.newPaidAmount,
          newBalance: result.balanceDue,
          newStatus: result.status,
        },
      });

      return ok(result);
    } catch (e) {
      if (e instanceof TripError) return fail(e.message, e.status);
      throw e;
    }
  } catch (e) {
    return handleError(e);
  }
}
