import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getAuthContext, requirePermission } from "@/lib/rbac";
import { ok, created, fail, handleError } from "@/lib/api";
import { writeAudit } from "@/lib/audit";

const createSchema = z.object({
  serialCode: z.string().min(2).max(50),
  plateNumber: z.string().max(20).optional().nullable(),
  make: z.string().max(50).optional().nullable(),
  model: z.string().max(50).optional().nullable(),
  year: z.coerce.number().int().min(1950).max(2100).optional().nullable(),
  capacityTons: z.coerce.number().nonnegative().optional().nullable(),
  status: z.enum(["active", "maintenance", "inactive"]).default("active"),
  notes: z.string().optional().nullable(),
});

export async function GET(req: NextRequest) {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "services.view");

    const sp = req.nextUrl.searchParams;
    const q = sp.get("q")?.trim() || "";
    const status = sp.get("status") || undefined;

    const trucks = await prisma.truck.findMany({
      where: {
        businessId: ctx.session.businessId,
        ...(status ? { status } : {}),
        ...(q
          ? {
              OR: [
                { serialCode: { contains: q, mode: "insensitive" } },
                { plateNumber: { contains: q, mode: "insensitive" } },
                { make: { contains: q, mode: "insensitive" } },
                { model: { contains: q, mode: "insensitive" } },
              ],
            }
          : {}),
      },
      include: {
        _count: { select: { trips: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 200,
    });

    return ok(
      trucks.map((t) => ({
        id: t.id,
        serialCode: t.serialCode,
        plateNumber: t.plateNumber,
        make: t.make,
        model: t.model,
        year: t.year,
        capacityTons: t.capacityTons ? Number(t.capacityTons) : null,
        status: t.status,
        notes: t.notes,
        tripCount: t._count.trips,
        createdAt: t.createdAt,
      }))
    );
  } catch (e) {
    return handleError(e);
  }
}

export async function POST(req: NextRequest) {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "services.trucks.manage");
    const input = createSchema.parse(await req.json());

    const existing = await prisma.truck.findFirst({
      where: {
        businessId: ctx.session.businessId,
        serialCode: input.serialCode,
      },
    });
    if (existing) return fail("A truck with this serial code already exists", 409);

    const truck = await prisma.truck.create({
      data: {
        businessId: ctx.session.businessId,
        serialCode: input.serialCode,
        plateNumber: input.plateNumber || null,
        make: input.make || null,
        model: input.model || null,
        year: input.year ?? null,
        capacityTons: input.capacityTons ?? null,
        status: input.status,
        notes: input.notes || null,
      },
    });

    await writeAudit({
      businessId: ctx.session.businessId,
      userId: ctx.session.userId,
      action: "truck.create",
      entityType: "Truck",
      entityId: truck.id,
      afterData: { serialCode: input.serialCode },
    });

    return created(truck);
  } catch (e) {
    return handleError(e);
  }
}
