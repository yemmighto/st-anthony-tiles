import { prisma } from "@/lib/db";
import { getAuthContext } from "@/lib/rbac";
import { markAllRead } from "@/lib/notifications";
import { ok, fail, handleError } from "@/lib/api";

export async function POST() {
  try {
    const ctx = await getAuthContext();
    if (!ctx) return fail("Unauthorized", 401);

    const result = await markAllRead(prisma, ctx.session.userId);
    return ok({ markedCount: result.count });
  } catch (e) {
    return handleError(e);
  }
}
