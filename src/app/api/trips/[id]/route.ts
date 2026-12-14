import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getAuthContext, requirePermission } from "@/lib/rbac";
import { writeAudit } from "@/lib/audit";
import { updateTrip, deleteTrip, TripError } from "@/lib/trips";
import { ok, fail, handleError } from "@/lib/api";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "services.view");
    const { id } = await params;

    const trip = await prisma.trip.findFirst({
      where: { id, businessId: ctx.session.businessId },
      include: {
        truck: true,
        driver: true,
        customer: { select: { id: true, name: true, phone: true } },
        relatedOrders: { select: { id: true, orderNumber: true }, orderBy: { orderNumber: "asc" } },
        expenses: { orderBy: { expenseDate: "desc" } },
        createdByUser: { select: { name: true } },
      },
    });
    if (!trip) return fail("Trip not found", 404);

    return ok(trip);
  } catch (e) {
    return handleError(e);
  }
}

const updateSchema = z.object({
  tripDate: z.string(),
  status: z.enum(["planned", "in_progress", "completed", "paid"]).optional(),
  truckId: z.string().uuid(),
  driverId: z.string().uuid(),
  customerId: z.string().uuid().nullable().optional(),
  customerName: z.string().optional().nullable(),
  customerPhone: z.string().optional().nullable(),
  origin: z.string().min(1),
  destination: z.string().min(1),
  distanceKm: z.coerce.number().nonnegative().optional().nullable(),
  loadDescription: z.string().optional().nullable(),
  loadWeightTons: z.coerce.number().nonnegative().optional().nullable(),
  relatedOrderIds: z.array(z.string().uuid()).optional(),
  customerCharge: z.coerce.number().nonnegative(),
  paidAmount: z.coerce.number().nonnegative(),
  driverSalary: z.coerce.number().nonnegative(),
  dispatchFee: z.coerce.number().nonnegative(),
  managerFee: z.coerce.number().nonnegative(),
  fuelLitres: z.coerce.number().nonnegative(),
  dieselPricePerLitre: z.coerce.number().nonnegative(),
  otherExpenses: z.coerce.number().nonnegative(),
  notes: z.string().optional().nullable(),
});

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "services.trip.edit");
    const { id } = await params;
    const input = updateSchema.parse(await req.json());

    try {
      await prisma.$transaction(async (tx) =>
        updateTrip(tx, {
          tripId: id,
          businessId: ctx.session.businessId,
          userId: ctx.session.userId,
          tripDate: new Date(input.tripDate),
          status: input.status,
          truckId: input.truckId,
          driverId: input.driverId,
          customerId: input.customerId ?? null,
          customerName: input.customerName,
          customerPhone: input.customerPhone ?? null,
          origin: input.origin,
          destination: input.destination,
          distanceKm: input.distanceKm ?? null,
          loadDescription: input.loadDescription ?? null,
          loadWeightTons: input.loadWeightTons ?? null,
          relatedOrderIds: input.relatedOrderIds ?? [],
          customerCharge: input.customerCharge,
          paidAmount: input.paidAmount,
          driverSalary: input.driverSalary,
          dispatchFee: input.dispatchFee,
          managerFee: input.managerFee,
          fuelLitres: input.fuelLitres,
          dieselPricePerLitre: input.dieselPricePerLitre,
          otherExpenses: input.otherExpenses,
          notes: input.notes ?? null,
        })
      );

      await writeAudit({
        businessId: ctx.session.businessId,
        userId: ctx.session.userId,
        action: "trip.update",
        entityType: "Trip",
        entityId: id,
      });

      return ok({ success: true });
    } catch (e) {
      if (e instanceof TripError) return fail(e.message, e.status);
      throw e;
    }
  } catch (e) {
    return handleError(e);
  }
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "services.trip.edit");
    const { id } = await params;

    try {
      const result = await prisma.$transaction(async (tx) =>
        deleteTrip(tx, { businessId: ctx.session.businessId, tripId: id })
      );

      await writeAudit({
        businessId: ctx.session.businessId,
        userId: ctx.session.userId,
        action: "trip.delete",
        entityType: "Trip",
        entityId: id,
        beforeData: { tripNumber: result.tripNumber },
      });

      return ok({ success: true });
    } catch (e) {
      if (e instanceof TripError) return fail(e.message, e.status);
      throw e;
    }
  } catch (e) {
    return handleError(e);
  }
}
