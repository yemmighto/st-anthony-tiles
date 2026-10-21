import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getAuthContext, requirePermission } from "@/lib/rbac";
import { ok, created, fail, handleError } from "@/lib/api";
import { writeAudit } from "@/lib/audit";

const createSchema = z.object({
  name: z.string().min(2).max(100),
  phone: z.string().max(30).optional().nullable(),
  licenseNumber: z.string().max(50).optional().nullable(),
  address: z.string().max(200).optional().nullable(),
  status: z.enum(["active", "inactive"]).default("active"),
  notes: z.string().optional().nullable(),
});

export async function GET(req: NextRequest) {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "services.view");

    const sp = req.nextUrl.searchParams;
    const q = sp.get("q")?.trim() || "";
    const status = sp.get("status") || undefined;

    const drivers = await prisma.driver.findMany({
      where: {
        businessId: ctx.session.businessId,
        ...(status ? { status } : {}),
        ...(q
          ? {
              OR: [
                { name: { contains: q, mode: "insensitive" } },
                { phone: { contains: q, mode: "insensitive" } },
                { licenseNumber: { contains: q, mode: "insensitive" } },
              ],
            }
          : {}),
      },
      include: { _count: { select: { trips: true } } },
      orderBy: { createdAt: "desc" },
      take: 200,
    });

    return ok(
      drivers.map((d) => ({
        id: d.id,
        name: d.name,
        phone: d.phone,
        licenseNumber: d.licenseNumber,
        address: d.address,
        status: d.status,
        notes: d.notes,
        tripCount: d._count.trips,
        createdAt: d.createdAt,
      }))
    );
  } catch (e) {
    return handleError(e);
  }
}

export async function POST(req: NextRequest) {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "services.drivers.manage");
    const input = createSchema.parse(await req.json());

    const driver = await prisma.driver.create({
      data: {
        businessId: ctx.session.businessId,
        name: input.name,
        phone: input.phone || null,
        licenseNumber: input.licenseNumber || null,
        address: input.address || null,
        status: input.status,
        notes: input.notes || null,
      },
    });

    await writeAudit({
      businessId: ctx.session.businessId,
      userId: ctx.session.userId,
      action: "driver.create",
      entityType: "Driver",
      entityId: driver.id,
      afterData: { name: input.name },
    });

    return created(driver);
  } catch (e) {
    return handleError(e);
  }
}
