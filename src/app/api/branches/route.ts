import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getAuthContext, requirePermission } from "@/lib/rbac";
import { ok, created, fail, handleError } from "@/lib/api";

export async function GET() {
  try {
    const ctx = await getAuthContext();
    // Users form and branch list both need this. Allow if any of these.
    if (
      !ctx ||
      (!ctx.permissions.has("branches.view") &&
        !ctx.permissions.has("users.view") &&
        !ctx.permissions.has("users.manage"))
    ) {
      return fail("Forbidden", 403);
    }

    const branches = await prisma.location.findMany({
      where: { businessId: ctx.session.businessId },
      include: {
        _count: { select: { userAccess: true } },
      },
      orderBy: { createdAt: "asc" },
    });

    return ok(branches);
  } catch (e) {
    return handleError(e);
  }
}

const branchSchema = z.object({
  name: z.string().min(2),
  code: z.string().min(2).regex(/^[A-Z0-9-]+$/, "Use uppercase letters, digits, and dashes only"),
  address: z.string().optional(),
  type: z.enum(["branch", "warehouse", "transit"]).default("branch"),
});

export async function POST(req: NextRequest) {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "branches.manage");

    const input = branchSchema.parse(await req.json());

    const existing = await prisma.location.findFirst({
      where: { businessId: ctx.session.businessId, code: input.code },
    });
    if (existing) return fail("A branch with this code already exists", 409);

    const branch = await prisma.location.create({
      data: {
        businessId: ctx.session.businessId,
        name: input.name,
        code: input.code,
        address: input.address,
        type: input.type,
      },
    });

    return created(branch);
  } catch (e) {
    return handleError(e);
  }
}
