import { NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { getAuthContext, requirePermission } from "@/lib/rbac";
import { writeAudit } from "@/lib/audit";
import { ok, fail, handleError } from "@/lib/api";

export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "purchase.approve");
    const { id } = await params;

    const po = await prisma.purchaseOrder.findFirst({
      where: { id, businessId: ctx.session.businessId },
    });
    if (!po) return fail("PO not found", 404);
    if (po.status !== "draft") return fail(`Cannot approve a PO in status ${po.status}`, 400);

    const updated = await prisma.purchaseOrder.update({
      where: { id },
      data: { status: "approved", approvedBy: ctx.session.userId, approvedAt: new Date() },
    });

    await writeAudit({
      businessId: ctx.session.businessId,
      userId: ctx.session.userId,
      action: "purchase_order.approve",
      entityType: "PurchaseOrder",
      entityId: id,
      afterData: { status: "approved" },
    });

    return ok(updated);
  } catch (e) {
    return handleError(e);
  }
}
