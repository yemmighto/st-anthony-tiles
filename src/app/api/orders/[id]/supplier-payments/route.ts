import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getAuthContext, requirePermission } from "@/lib/rbac";
import { writeAudit } from "@/lib/audit";
import { recordOrderSupplierPayment, OrderPaymentError } from "@/lib/order-payments";
import { ok, created, fail, handleError } from "@/lib/api";

const schema = z.object({
  idempotencyKey: z.string().uuid(),
  supplierId: z.string().uuid(),
  amount: z.coerce.number().positive(),
  method: z.enum(["cash", "transfer", "pos", "cheque"]),
  reference: z.string().optional().nullable(),
  notes: z.string().optional().nullable(),
});

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "purchase.approve");

    const { id } = await params;
    const input = schema.parse(await req.json());

    try {
      const result = await prisma.$transaction(
        async (tx) =>
          recordOrderSupplierPayment(tx, {
            businessId: ctx.session.businessId,
            orderId: id,
            supplierId: input.supplierId,
            amount: input.amount,
            method: input.method,
            reference: input.reference ?? null,
            notes: input.notes ?? null,
            userId: ctx.session.userId,
            idempotencyKey: input.idempotencyKey,
          }),
        { isolationLevel: "Serializable" }
      );

      await writeAudit({
        businessId: ctx.session.businessId,
        userId: ctx.session.userId,
        action: "order.supplier_payment",
        entityType: "Order",
        entityId: id,
        afterData: {
          paymentId: result.paymentId,
          supplierId: input.supplierId,
          amount: input.amount,
          method: input.method,
        },
      });

      return created(result);
    } catch (e) {
      if (e instanceof OrderPaymentError) return fail(e.message, e.status);
      throw e;
    }
  } catch (e) {
    return handleError(e);
  }
}
