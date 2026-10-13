import { NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { getAuthContext } from "@/lib/rbac";
import { markRead } from "@/lib/notifications";
import { ok, fail, handleError } from "@/lib/api";

export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await getAuthContext();
    if (!ctx) return fail("Unauthorized", 401);
    const { id } = await params;

    await markRead(prisma, ctx.session.userId, id);
    return ok({ success: true });
  } catch (e) {
    return handleError(e);
  }
}
