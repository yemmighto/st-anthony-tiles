import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getAuthContext, requirePermission } from "@/lib/rbac";
import { recordSupplierPayment, PurchaseError } from "@/lib/purchases";
import { writeAudit } from "@/lib/audit";
import { created, fail, handleError } from "@/lib/api";

const schema = z.object({
  idempotencyKey: z.string().uuid(),
  supplierId: z.string().uuid(),
  amount: z.coerce.number().positive(),
  method: z.enum(["cash", "transfer", "pos", "cheque"]),
  reference: z.string().optional(),
  notes: z.string().optional(),
});

export async function POST(req: NextRequest) {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "purchase.approve"); // supplier payments require approval level
    const input = schema.parse(await req.json());

    try {
      const result = await prisma.$transaction(
        async (tx) =>
          recordSupplierPayment(tx, {
            businessId: ctx.session.businessId,
            supplierId: input.supplierId,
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
        action: "supplier_payment.record",
        entityType: "SupplierPayment",
        entityId: result.paymentId,
        afterData: { supplierId: input.supplierId, amount: input.amount, allocated: result.allocated },
      });

      return created(result);
    } catch (e) {
      if (e instanceof PurchaseError) return fail(e.message, e.status);
      throw e;
    }
  } catch (e) {
    return handleError(e);
  }
}
