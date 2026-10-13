import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getAuthContext, requirePermission } from "@/lib/rbac";
import {
  completeSupplierReturn,
  SupplierReturnError,
} from "@/lib/supplier-returns";
import { writeAudit } from "@/lib/audit";
import { ok, fail, handleError } from "@/lib/api";

const schema = z.object({
  idempotencyKey: z.string().uuid(),
});

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "returns.process");
    const { id } = await params;
    const input = schema.parse(await req.json());

    // Verify branch access
    const ret = await prisma.supplierReturn.findFirst({
      where: { id, businessId: ctx.session.businessId },
      select: { locationId: true },
    });
    if (!ret) return fail("Supplier return not found", 404);
    if (!ctx.locationIds.includes(ret.locationId)) {
      return fail("No access to this branch", 403);
    }

    try {
      const result = await prisma.$transaction(
        async (tx) =>
          completeSupplierReturn(tx, {
            businessId: ctx.session.businessId,
            returnId: id,
            userId: ctx.session.userId,
            idempotencyKey: input.idempotencyKey,
          }),
        { isolationLevel: "Serializable" }
      );

      await writeAudit({
        businessId: ctx.session.businessId,
        userId: ctx.session.userId,
        action: "supplier_return.complete",
        entityType: "SupplierReturn",
        entityId: id,
        afterData: {
          totalCredit: result.totalCredit,
          appliedToReceipt: result.appliedToReceipt,
          creditNoteAmount: result.creditNoteAmount,
        },
      });

      return ok(result);
    } catch (e) {
      if (e instanceof SupplierReturnError) return fail(e.message, e.status);
      throw e;
    }
  } catch (e) {
    return handleError(e);
  }
}
