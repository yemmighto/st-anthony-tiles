import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getAuthContext, requirePermission } from "@/lib/rbac";
import { writeAudit } from "@/lib/audit";
import { createTrip, TripError } from "@/lib/trips";
import { ok, created, fail, handleError } from "@/lib/api";

const createSchema = z.object({
  idempotencyKey: z.string().uuid(),
  tripDate: z.string(),
  status: z.enum(["planned", "in_progress", "completed", "paid"]).default("completed"),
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
  relatedOrderId: z.string().uuid().nullable().optional(),
  customerCharge: z.coerce.number().nonnegative(),
  paidAmount: z.coerce.number().nonnegative().default(0),
  driverSalary: z.coerce.number().nonnegative().default(0),
  dispatchFee: z.coerce.number().nonnegative().default(0),
  managerFee: z.coerce.number().nonnegative().default(0),
  fuelLitres: z.coerce.number().nonnegative().default(0),
  dieselPricePerLitre: z.coerce.number().nonnegative().default(0),
  otherExpenses: z.coerce.number().nonnegative().default(0),
  notes: z.string().optional().nullable(),
});

export async function GET(req: NextRequest) {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "services.view");

    const sp = req.nextUrl.searchParams;
    const q = sp.get("q")?.trim() || "";
    const status = sp.get("status") || undefined;
    const truckId = sp.get("truckId") || undefined;
    const driverId = sp.get("driverId") || undefined;
    const from = sp.get("from") || undefined;
    const to = sp.get("to") || undefined;

    const trips = await prisma.trip.findMany({
      where: {
        businessId: ctx.session.businessId,
        ...(status ? { status } : {}),
        ...(truckId ? { truckId } : {}),
        ...(driverId ? { driverId } : {}),
        ...(from || to
          ? {
              tripDate: {
                ...(from ? { gte: new Date(from) } : {}),
                ...(to ? { lte: new Date(to + "T23:59:59") } : {}),
              },
            }
          : {}),
        ...(q
          ? {
              OR: [
                { tripNumber: { contains: q, mode: "insensitive" } },
                { customerName: { contains: q, mode: "insensitive" } },
                { origin: { contains: q, mode: "insensitive" } },
                { destination: { contains: q, mode: "insensitive" } },
              ],
            }
          : {}),
      },
      include: {
        truck: { select: { id: true, serialCode: true, plateNumber: true } },
        driver: { select: { id: true, name: true } },
      },
      orderBy: [{ tripDate: "desc" }, { createdAt: "desc" }],
      take: 300,
    });

    return ok(
      trips.map((t) => ({
        id: t.id,
        tripNumber: t.tripNumber,
        tripDate: t.tripDate,
        status: t.status,
        truck: t.truck,
        driver: t.driver,
        customerName: t.customerName,
        origin: t.origin,
        destination: t.destination,
        customerCharge: Number(t.customerCharge),
        totalTripCost: Number(t.totalTripCost),
        grossProfit: Number(t.grossProfit),
        balanceDue: Number(t.balanceDue),
      }))
    );
  } catch (e) {
    return handleError(e);
  }
}

export async function POST(req: NextRequest) {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "services.trip.record");
    const input = createSchema.parse(await req.json());

    try {
      const result = await prisma.$transaction(
        async (tx) => {
          // Idempotency: try to reserve the key inside the transaction.
          // If another request already used this key, return that trip.
          const inserted = await tx.$executeRaw`
            INSERT INTO "idempotency_keys" ("key", "scope", "userId", "createdAt")
            VALUES (${input.idempotencyKey}, 'trip_create', ${ctx.session.userId}, NOW())
            ON CONFLICT ("key") DO NOTHING
          `;

          if (inserted === 0) {
            const existing = await tx.idempotencyKey.findUnique({
              where: { key: input.idempotencyKey },
            });
            if (existing?.resultRef) {
              const trip = await tx.trip.findFirst({
                where: { id: existing.resultRef },
                select: {
                  id: true,
                  tripNumber: true,
                  customerCharge: true,
                  totalTripCost: true,
                  grossProfit: true,
                  balanceDue: true,
                },
              });
              if (trip) {
                return {
                  id: trip.id,
                  tripNumber: trip.tripNumber,
                  customerCharge: Number(trip.customerCharge),
                  totalTripCost: Number(trip.totalTripCost),
                  grossProfit: Number(trip.grossProfit),
                  balanceDue: Number(trip.balanceDue),
                  idempotentReplay: true,
                };
              }
            }
            throw new TripError("Duplicate request in progress", 409);
          }

          const created_ = await createTrip(tx, {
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
            relatedOrderId: input.relatedOrderId ?? null,
            customerCharge: input.customerCharge,
            paidAmount: input.paidAmount,
            driverSalary: input.driverSalary,
            dispatchFee: input.dispatchFee,
            managerFee: input.managerFee,
            fuelLitres: input.fuelLitres,
            dieselPricePerLitre: input.dieselPricePerLitre,
            otherExpenses: input.otherExpenses,
            notes: input.notes ?? null,
          });

          await tx.idempotencyKey.update({
            where: { key: input.idempotencyKey },
            data: { resultRef: created_.id },
          });

          return { ...created_, idempotentReplay: false };
        },
        { isolationLevel: "Serializable" }
      );

      if (!result.idempotentReplay) {
        await writeAudit({
          businessId: ctx.session.businessId,
          userId: ctx.session.userId,
          action: "trip.create",
          entityType: "Trip",
          entityId: result.id,
          afterData: {
            tripNumber: result.tripNumber,
            customerCharge: input.customerCharge,
          },
        });
      }

      return created(result);
    } catch (e) {
      if (e instanceof TripError) return fail(e.message, e.status);
      throw e;
    }
  } catch (e) {
    return handleError(e);
  }
}
