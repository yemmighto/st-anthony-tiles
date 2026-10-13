import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getAuthContext, requirePermission } from "@/lib/rbac";
import { recordCustomerPayment, PaymentError } from "@/lib/customer-payments";
import { writeAudit } from "@/lib/audit";
import { created, fail, handleError } from "@/lib/api";

const schema = z.object({
  idempotencyKey: z.string().uuid(),
  customerId: z.string().uuid(),
  amount: z.coerce.number().positive(),
  method: z.enum(["cash", "transfer", "pos"]),
  reference: z.string().optional(),
  notes: z.string().optional(),
});

export async function POST(req: NextRequest) {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "payment.receive");

    const input = schema.parse(await req.json());

    try {
      const result = await prisma.$transaction(
        async (tx) =>
          recordCustomerPayment(tx, {
            businessId: ctx.session.businessId,
            customerId: input.customerId,
            amount: input.amount,
            method: input.method,
            reference: input.reference,
            notes: input.notes,
            userId: ctx.session.userId,
            idempotencyKey: input.idempotencyKey,
          }),
        { isolationLevel: "Serializable" }
      );

      await writeAudit({
        businessId: ctx.session.businessId,
        userId: ctx.session.userId,
        action: "customer_payment.record",
        entityType: "CustomerPayment",
        entityId: result.paymentId,
        afterData: {
          customerId: input.customerId,
          amount: input.amount,
          allocated: result.allocated,
          unallocated: result.unallocated,
        },
      });

      return created(result);
    } catch (e) {
      if (e instanceof PaymentError) return fail(e.message, e.status);
      throw e;
    }
  } catch (e) {
    return handleError(e);
  }
}
