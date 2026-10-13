import { prisma } from "@/lib/db";

/**
 * Write an audit log entry.
 * Best-effort: failures are logged but never break the caller.
 */
export async function writeAudit(params: {
  businessId: string;
  userId?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  beforeData?: unknown;
  afterData?: unknown;
  reason?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}) {
  try {
    await prisma.auditLog.create({
      data: {
        businessId: params.businessId,
        userId: params.userId ?? null,
        action: params.action,
        entityType: params.entityType,
        entityId: params.entityId ?? null,
        beforeData: params.beforeData
          ? (params.beforeData as object)
          : undefined,
        afterData: params.afterData
          ? (params.afterData as object)
          : undefined,
        reason: params.reason ?? null,
        ipAddress: params.ipAddress ?? null,
        userAgent: params.userAgent ?? null,
      },
    });
  } catch (e) {
    console.error("[audit] failed to write audit log:", e);
  }
}
