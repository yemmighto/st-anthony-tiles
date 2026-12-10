import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getAuthContext, requirePermission } from "@/lib/rbac";
import { writeAudit } from "@/lib/audit";
import { ok, created, fail, handleError } from "@/lib/api";
import { dec } from "@/lib/money";

const createSchema = z.object({
  saleId: z.string().uuid(),
  reason: z.string().min(3),
  notes: z.string().optional(),
  lines: z
    .array(
      z.object({
        saleLineId: z.string().uuid(),
        quantity: z.coerce.number().positive(),
        condition: z.enum(["sellable", "damaged", "write_off"]),
        notes: z.string().optional(),
      })
    )
    .min(1),
});

export async function GET(req: NextRequest) {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "sales.view");

    const sp = req.nextUrl.searchParams;
    const status = sp.get("status") || undefined;
    const q = sp.get("q")?.trim() || "";
    const locationId = sp.get("locationId") || undefined;

    if (locationId && !ctx.locationIds.includes(locationId)) return ok([]);
    const locationFilter = locationId ? [locationId] : ctx.locationIds;

    const returns = await prisma.return.findMany({
      where: {
        businessId: ctx.session.businessId,
        locationId: { in: locationFilter },
        ...(status ? { status } : {}),
        ...(q
          ? {
              OR: [
                { returnNumber: { contains: q, mode: "insensitive" } },
                { reason: { contains: q, mode: "insensitive" } },
                { sale: { invoiceNumber: { contains: q, mode: "insensitive" } } },
              ],
            }
          : {}),
      },
      include: {
        location: { select: { id: true, name: true, code: true } },
        sale: { select: { id: true, invoiceNumber: true } },
        customer: { select: { id: true, name: true } },
        createdByUser: { select: { name: true } },
        _count: { select: { lines: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 200,
    });

    return ok(
      returns.map((r) => ({
        id: r.id,
        returnNumber: r.returnNumber,
        status: r.status,
        reason: r.reason,
        totalCredit: Number(r.totalCredit),
        appliedToSale: Number(r.appliedToSale),
        creditedToCustomer: Number(r.creditedToCustomer),
        location: r.location,
        sale: r.sale,
        customer: r.customer,
        createdBy: r.createdByUser.name,
        linesCount: r._count.lines,
        createdAt: r.createdAt,
        completedAt: r.completedAt,
      }))
    );
  } catch (e) {
    return handleError(e);
  }
}

export async function POST(req: NextRequest) {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "returns.process");

    const input = createSchema.parse(await req.json());

    // Load sale
    const sale = await prisma.sale.findFirst({
      where: { id: input.saleId, businessId: ctx.session.businessId },
      include: {
        lines: {
          include: {
            returnLines: {
              where: { returnRecord: { status: "completed" } },
              select: { quantity: true },
            },
          },
        },
      },
    });
    if (!sale) return fail("Sale not found", 404);
    if (sale.status !== "finalized") return fail("Can only return finalized sales", 400);
    if (!ctx.locationIds.includes(sale.locationId)) {
      return fail("No access to this sale's branch", 403);
    }

    const lineMap = new Map(sale.lines.map((l) => [l.id, l]));

    // Validate lines
    for (const l of input.lines) {
      const sl = lineMap.get(l.saleLineId);
      if (!sl) return fail(`Sale line ${l.saleLineId} not found`, 400);
      const alreadyReturned = sl.returnLines.reduce((s, r) => s + Number(r.quantity), 0);
      const maxReturnable = Number(sl.quantity) - alreadyReturned;
      if (l.quantity > maxReturnable + 0.001) {
        return fail(
          `Line return of ${l.quantity} exceeds remaining returnable ${maxReturnable}`,
          400
        );
      }
    }

    // Sequence
    const seqRows = await prisma.$queryRaw<Array<{ returnSeq: number }>>`
      UPDATE "businesses" SET "returnSeq" = "returnSeq" + 1
      WHERE id = ${ctx.session.businessId}
      RETURNING "returnSeq"
    `;
    if (!seqRows.length) return fail("Business not found", 500);
    const seq = seqRows[0].returnSeq;
    const returnNumber = `RTN-${String(seq).padStart(6, "0")}`;

    // Create draft
    const created_ = await prisma.return.create({
      data: {
        businessId: ctx.session.businessId,
        locationId: sale.locationId,
        saleId: sale.id,
        customerId: sale.customerId,
        returnNumber,
        status: "draft",
        reason: input.reason,
        notes: input.notes || null,
        createdBy: ctx.session.userId,
      },
    });

    await prisma.returnLine.createMany({
      data: input.lines.map((l) => {
        const sl = lineMap.get(l.saleLineId)!;
        const qty = Number(l.quantity);
        // Effective per-unit price = what the customer actually paid per sale
        // unit (piece for piece-tracked, carton/base-unit for legacy).
        // This is correct for:
        //   - Legacy sales with no discount: lineTotal/qty == unitPrice
        //   - Legacy sales with discount: refunds proportionally, not at
        //     pre-discount unitPrice (fixes prior overcredit)
        //   - Piece sales: lineTotal/qty == average per-piece price
        const soldQty = Number(sl.quantity);
        const effectiveUnitPrice =
          soldQty > 0 ? Number(sl.lineTotal) / soldQty : Number(sl.unitPrice);
        return {
          returnId: created_.id,
          saleLineId: l.saleLineId,
          productVariantId: sl.productVariantId,
          quantity: dec(qty),
          unitPrice: dec(effectiveUnitPrice),
          lineCredit: dec(qty * effectiveUnitPrice),
          condition: l.condition,
          notes: l.notes || null,
        };
      }),
    });

    await writeAudit({
      businessId: ctx.session.businessId,
      userId: ctx.session.userId,
      action: "return.create",
      entityType: "Return",
      entityId: created_.id,
      afterData: { returnNumber, saleId: sale.id },
    });

    return created({ id: created_.id, returnNumber });
  } catch (e) {
    return handleError(e);
  }
}
