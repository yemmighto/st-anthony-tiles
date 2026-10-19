import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getAuthContext, requirePermission } from "@/lib/rbac";
import { writeAudit } from "@/lib/audit";
import { ok, fail, handleError } from "@/lib/api";

const patchSchema = z.object({
  name: z.string().min(2).optional(),
  code: z
    .string()
    .min(2)
    .regex(/^[A-Z0-9-]+$/, "Use uppercase letters, digits, and dashes only")
    .optional(),
  address: z.string().optional().nullable(),
  type: z.enum(["branch", "warehouse", "transit"]).optional(),
  status: z.enum(["active", "archived"]).optional(),
});

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "branches.manage");

    const { id } = await params;
    const input = patchSchema.parse(await req.json());

    const existing = await prisma.location.findFirst({
      where: { id, businessId: ctx.session.businessId },
    });
    if (!existing) return fail("Branch not found", 404);

    // If code is being changed, ensure it stays unique within the business
    if (input.code && input.code !== existing.code) {
      const clash = await prisma.location.findFirst({
        where: {
          businessId: ctx.session.businessId,
          code: input.code,
          NOT: { id },
        },
        select: { id: true },
      });
      if (clash) return fail("A branch with this code already exists", 409);
    }

    const updated = await prisma.location.update({
      where: { id },
      data: {
        name: input.name ?? undefined,
        code: input.code ?? undefined,
        address: input.address === undefined ? undefined : input.address,
        type: input.type ?? undefined,
        status: input.status ?? undefined,
      },
    });

    await writeAudit({
      businessId: ctx.session.businessId,
      userId: ctx.session.userId,
      action: "branch.update",
      entityType: "Location",
      entityId: id,
      beforeData: {
        name: existing.name,
        code: existing.code,
        address: existing.address,
        type: existing.type,
        status: existing.status,
      },
      afterData: input,
    });

    return ok(updated);
  } catch (e) {
    return handleError(e);
  }
}
