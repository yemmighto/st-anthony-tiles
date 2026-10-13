import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getAuthContext, requirePermission } from "@/lib/rbac";
import { confirmGoodsReceipt, PurchaseError } from "@/lib/purchases";
import { writeAudit } from "@/lib/audit";
import { created, fail, handleError } from "@/lib/api";

const bodySchema = z.object({
  idempotencyKey: z.string().uuid(),
});

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "purchase.create");
    const { id } = await params;
    const { idempotencyKey } = bodySchema.parse(await req.json());

    try {
      const result = await prisma.$transaction(
        async (tx) =>
          confirmGoodsReceipt(tx, {
            businessId: ctx.session.businessId,
            receiptId: id,
            userId: ctx.session.userId,
            idempotencyKey,
          }),
        { isolationLevel: "Serializable" }
      );

      await writeAudit({
        businessId: ctx.session.businessId,
        userId: ctx.session.userId,
        action: "goods_receipt.confirm",
        entityType: "GoodsReceipt",
        entityId: id,
        afterData: { receiptNumber: result.receiptNumber, totalAmount: result.totalAmount },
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
