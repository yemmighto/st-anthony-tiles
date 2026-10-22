import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getAuthContext, requirePermission } from "@/lib/rbac";
import { ok, created, fail, handleError } from "@/lib/api";
import { writeAudit } from "@/lib/audit";
import { dec } from "@/lib/money";

const createSchema = z.object({
  truckId: z.string().uuid(),
  tripId: z.string().uuid().nullable().optional(),
  type: z.enum(["tyre", "service", "repair", "other"]),
  description: z.string().min(1).max(200),
  amount: z.coerce.number().positive(),
  expenseDate: z.string(), // ISO date
  notes: z.string().max(500).optional().nullable(),
});

export async function GET(req: NextRequest) {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "services.view");

    const sp = req.nextUrl.searchParams;
    const truckId = sp.get("truckId") || undefined;
    const tripId = sp.get("tripId") || undefined;
    const type = sp.get("type") || undefined;
    const from = sp.get("from") || undefined;
    const to = sp.get("to") || undefined;

    const expenses = await prisma.tripExpense.findMany({
      where: {
        businessId: ctx.session.businessId,
        ...(truckId ? { truckId } : {}),
        ...(tripId ? { tripId } : {}),
        ...(type ? { type } : {}),
        ...(from || to
          ? {
              expenseDate: {
                ...(from ? { gte: new Date(from) } : {}),
                ...(to ? { lte: new Date(to + "T23:59:59") } : {}),
              },
            }
          : {}),
      },
      include: {
        truck: { select: { id: true, serialCode: true } },
        trip: { select: { id: true, tripNumber: true } },
      },
      orderBy: [{ expenseDate: "desc" }, { createdAt: "desc" }],
      take: 500,
    });

    return ok(
      expenses.map((e) => ({
        id: e.id,
        truckId: e.truckId,
        tripId: e.tripId,
        type: e.type,
        description: e.description,
        amount: Number(e.amount),
        expenseDate: e.expenseDate,
        notes: e.notes,
        truck: e.truck,
        trip: e.trip,
        createdAt: e.createdAt,
      }))
    );
  } catch (e) {
    return handleError(e);
  }
}

export async function POST(req: NextRequest) {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "services.expenses.record");
    const input = createSchema.parse(await req.json());

    // Validate truck belongs to business
    const truck = await prisma.truck.findFirst({
      where: { id: input.truckId, businessId: ctx.session.businessId },
      select: { id: true, serialCode: true },
    });
    if (!truck) return fail("Truck not found", 404);

    // Validate trip (if linked) belongs to business AND to that truck
    if (input.tripId) {
      const trip = await prisma.trip.findFirst({
        where: { id: input.tripId, businessId: ctx.session.businessId },
        select: { id: true, truckId: true, tripNumber: true },
      });
      if (!trip) return fail("Trip not found", 404);
      if (trip.truckId !== input.truckId) {
        return fail("Selected trip does not belong to the selected truck", 400);
      }
    }

    const expense = await prisma.tripExpense.create({
      data: {
        businessId: ctx.session.businessId,
        truckId: input.truckId,
        tripId: input.tripId ?? null,
        type: input.type,
        description: input.description,
        amount: dec(input.amount),
        expenseDate: new Date(input.expenseDate),
        notes: input.notes || null,
        createdBy: ctx.session.userId,
      },
    });

    await writeAudit({
      businessId: ctx.session.businessId,
      userId: ctx.session.userId,
      action: "trip_expense.create",
      entityType: "TripExpense",
      entityId: expense.id,
      afterData: {
        truck: truck.serialCode,
        type: input.type,
        amount: input.amount,
      },
    });

    return created(expense);
  } catch (e) {
    return handleError(e);
  }
}
