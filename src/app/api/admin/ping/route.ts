import { getAuthContext, requirePermission } from "@/lib/rbac";
import { ok, handleError } from "@/lib/api";

/**
 * Test endpoint for RBAC.
 * Requires "users.manage" permission.
 *  - Owner → 200
 *  - Cashier → 403
 *  - Logged out → 401
 */
export async function GET() {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "users.manage");
    return ok({
      message: "You have users.manage",
      user: ctx!.session.email,
    });
  } catch (e) {
    return handleError(e);
  }
}
