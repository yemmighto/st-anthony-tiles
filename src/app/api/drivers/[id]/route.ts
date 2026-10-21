import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getAuthContext, requirePermission } from "@/lib/rbac";
import { ok, fail, handleError } from "@/lib/api";
import { writeAudit } from "@/lib/audit";

const patchSchema = z.object({
  name: z.string().min(2).max(100).optional(),
  phone: z.string().max(30).optional().nullable(),
  licenseNumber: z.string().max(50).optional().nullable(),
  address: z.string().max(200).optional().nullable(),
  status: z.enum(["active", "inactive"]).optional(),
  notes: z.string().optional().nullable(),
});

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "services.drivers.manage");
    const { id } = await params;
    const input = patchSchema.parse(await req.json());

    const existing = await prisma.driver.findFirst({
      where: { id, businessId: ctx.session.businessId },
    });
    if (!existing) return fail("Driver not found", 404);

    const updated = await prisma.driver.update({
      where: { id },
      data: {
        name: input.name ?? undefined,
        phone: input.phone === undefined ? undefined : input.phone,
        licenseNumber: input.licenseNumber === undefined ? undefined : input.licenseNumber,
        address: input.address === undefined ? undefined : input.address,
        status: input.status ?? undefined,
        notes: input.notes === undefined ? undefined : input.notes,
      },
    });

    await writeAudit({
      businessId: ctx.session.businessId,
      userId: ctx.session.userId,
      action: "driver.update",
      entityType: "Driver",
      entityId: id,
      afterData: input,
    });

    return ok(updated);
  } catch (e) {
    return handleError(e);
  }
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "services.drivers.manage");
    const { id } = await params;

    const existing = await prisma.driver.findFirst({
      where: { id, businessId: ctx.session.businessId },
    });
    if (!existing) return fail("Driver not found", 404);

    const tripCount = await prisma.trip.count({ where: { driverId: id } });
    if (tripCount > 0) {
      return fail(
        `Cannot delete this driver — ${tripCount} trip${tripCount === 1 ? "" : "s"} recorded. Set status to "inactive" instead.`,
        409
      );
    }

    await prisma.driver.delete({ where: { id } });

    await writeAudit({
      businessId: ctx.session.businessId,
      userId: ctx.session.userId,
      action: "driver.delete",
      entityType: "Driver",
      entityId: id,
      beforeData: { name: existing.name },
    });

    return ok({ success: true });
  } catch (e) {
    return handleError(e);
  }
}
