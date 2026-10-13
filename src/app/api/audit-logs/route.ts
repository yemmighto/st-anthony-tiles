import { NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { getAuthContext, requirePermission } from "@/lib/rbac";
import { ok, fail, handleError } from "@/lib/api";

export async function GET(req: NextRequest) {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "audit.view");

    const sp = req.nextUrl.searchParams;
    const q = sp.get("q")?.trim() || "";
    const action = sp.get("action") || undefined;
    const entityType = sp.get("entityType") || undefined;
    const userId = sp.get("userId") || undefined;
    const from = sp.get("from") || undefined;
    const to = sp.get("to") || undefined;
    const page = Math.max(1, Number(sp.get("page") || 1));
    const pageSize = Math.min(100, Math.max(10, Number(sp.get("pageSize") || 50)));

    const where = {
      businessId: ctx.session.businessId,
      ...(action ? { action } : {}),
      ...(entityType ? { entityType } : {}),
      ...(userId ? { userId } : {}),
      ...(from || to
        ? {
            createdAt: {
              ...(from ? { gte: new Date(from) } : {}),
              ...(to ? { lte: new Date(to + "T23:59:59") } : {}),
            },
          }
        : {}),
      ...(q
        ? {
            OR: [
              { action: { contains: q, mode: "insensitive" as const } },
              { entityType: { contains: q, mode: "insensitive" as const } },
              { entityId: { contains: q, mode: "insensitive" as const } },
              { reason: { contains: q, mode: "insensitive" as const } },
            ],
          }
        : {}),
    };

    const [total, rows] = await Promise.all([
      prisma.auditLog.count({ where }),
      prisma.auditLog.findMany({
        where,
        include: {
          user: { select: { id: true, name: true, email: true } },
        },
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);

    // Collect distinct action values for the filter dropdown
    const distinctActions = await prisma.auditLog.findMany({
      where: { businessId: ctx.session.businessId },
      select: { action: true },
      distinct: ["action"],
      orderBy: { action: "asc" },
    });

    const distinctEntities = await prisma.auditLog.findMany({
      where: { businessId: ctx.session.businessId },
      select: { entityType: true },
      distinct: ["entityType"],
      orderBy: { entityType: "asc" },
    });

    return ok({
      rows: rows.map((r) => ({
        id: r.id,
        action: r.action,
        entityType: r.entityType,
        entityId: r.entityId,
        reason: r.reason,
        ipAddress: r.ipAddress,
        userAgent: r.userAgent,
        beforeData: r.beforeData,
        afterData: r.afterData,
        createdAt: r.createdAt,
        user: r.user,
      })),
      total,
      page,
      pageSize,
      pages: Math.ceil(total / pageSize),
      filters: {
        actions: distinctActions.map((a) => a.action),
        entityTypes: distinctEntities.map((e) => e.entityType),
      },
    });
  } catch (e) {
    return handleError(e);
  }
}
