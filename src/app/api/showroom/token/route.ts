import { NextRequest } from "next/server";
import { randomUUID } from "crypto";
import { prisma } from "@/lib/db";
import { getAuthContext, requirePermission } from "@/lib/rbac";
import { ok, handleError } from "@/lib/api";
import { writeAudit } from "@/lib/audit";

export async function GET(_req: NextRequest) {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "products.view");
    const biz = await prisma.business.findUnique({
      where: { id: ctx.session.businessId },
      select: { showroomToken: true, name: true },
    });
    return ok({
      token: biz?.showroomToken ?? null,
      businessName: biz?.name ?? null,
    });
  } catch (e) {
    return handleError(e);
  }
}

export async function POST(_req: NextRequest) {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "products.manage");
    const newToken = randomUUID().replace(/-/g, "").slice(0, 24);
    const updated = await prisma.business.update({
      where: { id: ctx.session.businessId },
      data: { showroomToken: newToken },
      select: { showroomToken: true, name: true },
    });
    await writeAudit({
      businessId: ctx.session.businessId,
      userId: ctx.session.userId,
      action: "showroom.token_regenerated",
      entityType: "Business",
      entityId: ctx.session.businessId,
      afterData: { token: newToken },
    });
    return ok({
      token: updated.showroomToken,
      businessName: updated.name,
    });
  } catch (e) {
    return handleError(e);
  }
}
