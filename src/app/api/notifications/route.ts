import { NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { getAuthContext, requirePermission } from "@/lib/rbac";
import { listNotifications } from "@/lib/notifications";
import { ok, handleError } from "@/lib/api";

export async function GET(req: NextRequest) {
  try {
    const ctx = await getAuthContext();
    if (!ctx) return ok({ unreadCount: 0, rows: [] });

    const sp = req.nextUrl.searchParams;
    const limit = Math.min(50, Math.max(5, Number(sp.get("limit") || 20)));

    const result = await listNotifications(prisma, ctx.session.userId, limit);

    return ok({
      unreadCount: result.unreadCount,
      rows: result.rows.map((n) => ({
        id: n.id,
        type: n.type,
        title: n.title,
        message: n.message,
        link: n.link,
        readAt: n.readAt,
        createdAt: n.createdAt,
      })),
    });
  } catch (e) {
    return handleError(e);
  }
}
