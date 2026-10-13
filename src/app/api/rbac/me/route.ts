import { getAuthContext } from "@/lib/rbac";
import { ok, handleError } from "@/lib/api";

export async function GET() {
  try {
    const ctx = await getAuthContext();
    if (!ctx) {
      return ok({ authenticated: false });
    }
    return ok({
      authenticated: true,
      session: ctx.session,
      permissions: Array.from(ctx.permissions).sort(),
      locationIds: ctx.locationIds,
    });
  } catch (e) {
    return handleError(e);
  }
}
