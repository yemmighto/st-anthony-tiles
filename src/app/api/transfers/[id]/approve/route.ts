import { NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { getAuthContext, requirePermission } from "@/lib/rbac";
import { writeAudit } from "@/lib/audit";
import { ok, fail, handleError } from "@/lib/api";

export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "inventory.adjust");
    const { id } = await params;

    const t = await prisma.stockTransfer.findFirst({
      where: { id, businessId: ctx.session.businessId },
    });
    if (!t) return fail("Transfer not found", 404);

    // Approver must have access to either side of the transfer
    const hasAccess =
      ctx.locationIds.includes(t.sourceLocationId) ||
      ctx.locationIds.includes(t.destinationLocationId);
    if (!hasAccess) {
      return fail("You don't have access to either branch on this transfer", 403);
    }
    if (t.status !== "draft") return fail(`Cannot approve transfer in status ${t.status}`, 400);

    const updated = await prisma.stockTransfer.update({
      where: { id },
      data: { status: "approved", approvedBy: ctx.session.userId, approvedAt: new Date() },
    });

    await writeAudit({
      businessId: ctx.session.businessId,
      userId: ctx.session.userId,
      action: "transfer.approve",
      entityType: "StockTransfer",
      entityId: id,
      afterData: { status: "approved" },
    });

    return ok({ id: updated.id, status: updated.status });
  } catch (e) {
    return handleError(e);
  }
}
