import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getAuthContext, requirePermission } from "@/lib/rbac";
import { ok, fail, handleError } from "@/lib/api";
import { writeAudit } from "@/lib/audit";

const patchSchema = z.object({
  serialCode: z.string().min(2).max(50).optional(),
  plateNumber: z.string().max(20).optional().nullable(),
  make: z.string().max(50).optional().nullable(),
  model: z.string().max(50).optional().nullable(),
  year: z.coerce.number().int().min(1950).max(2100).optional().nullable(),
  capacityTons: z.coerce.number().nonnegative().optional().nullable(),
  status: z.enum(["active", "maintenance", "inactive"]).optional(),
  notes: z.string().optional().nullable(),
});

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "services.trucks.manage");
    const { id } = await params;
    const input = patchSchema.parse(await req.json());

    const existing = await prisma.truck.findFirst({
      where: { id, businessId: ctx.session.businessId },
    });
    if (!existing) return fail("Truck not found", 404);

    if (input.serialCode && input.serialCode !== existing.serialCode) {
      const clash = await prisma.truck.findFirst({
        where: {
          businessId: ctx.session.businessId,
          serialCode: input.serialCode,
          NOT: { id },
        },
      });
      if (clash) return fail("A truck with this serial code already exists", 409);
    }

    const updated = await prisma.truck.update({
      where: { id },
      data: {
        serialCode: input.serialCode ?? undefined,
        plateNumber: input.plateNumber === undefined ? undefined : input.plateNumber,
        make: input.make === undefined ? undefined : input.make,
        model: input.model === undefined ? undefined : input.model,
        year: input.year === undefined ? undefined : input.year,
        capacityTons: input.capacityTons === undefined ? undefined : input.capacityTons,
        status: input.status ?? undefined,
        notes: input.notes === undefined ? undefined : input.notes,
      },
    });

    await writeAudit({
      businessId: ctx.session.businessId,
      userId: ctx.session.userId,
      action: "truck.update",
      entityType: "Truck",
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
    requirePermission(ctx, "services.trucks.manage");
    const { id } = await params;

    const existing = await prisma.truck.findFirst({
      where: { id, businessId: ctx.session.businessId },
    });
    if (!existing) return fail("Truck not found", 404);

    const tripCount = await prisma.trip.count({ where: { truckId: id } });
    if (tripCount > 0) {
      return fail(
        `Cannot delete this truck — it has ${tripCount} trip${tripCount === 1 ? "" : "s"} recorded. Set status to "inactive" instead.`,
        409
      );
    }

    await prisma.truck.delete({ where: { id } });

    await writeAudit({
      businessId: ctx.session.businessId,
      userId: ctx.session.userId,
      action: "truck.delete",
      entityType: "Truck",
      entityId: id,
      beforeData: { serialCode: existing.serialCode },
    });

    return ok({ success: true });
  } catch (e) {
    return handleError(e);
  }
}
