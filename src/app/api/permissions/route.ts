import { prisma } from "@/lib/db";
import { getAuthContext, requirePermission } from "@/lib/rbac";
import { ok, handleError } from "@/lib/api";

export async function GET() {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "roles.view");

    const perms = await prisma.permission.findMany({
      orderBy: [{ category: "asc" }, { key: "asc" }],
    });

    // Group by category for easy UI rendering
    const grouped: Record<string, { key: string; description: string }[]> = {};
    for (const p of perms) {
      grouped[p.category] ??= [];
      grouped[p.category].push({ key: p.key, description: p.description });
    }

    return ok(grouped);
  } catch (e) {
    return handleError(e);
  }
}
