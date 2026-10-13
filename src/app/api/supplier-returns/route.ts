import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getAuthContext, requirePermission } from "@/lib/rbac";
import { writeAudit } from "@/lib/audit";
import { ok, created, fail, handleError } from "@/lib/api";
import { dec } from "@/lib/money";

const createSchema = z.object({
  goodsReceiptId: z.string().uuid(),
  reason: z.string().min(3),
  notes: z.string().optional(),
  lines: z
    .array(
      z.object({
        goodsReceiptLineId: z.string().uuid(),
        quantity: z.coerce.number().positive(),
        notes: z.string().optional(),
      })
    )
    .min(1),
});

export async function GET(req: NextRequest) {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "purchase.view");

    const sp = req.nextUrl.searchParams;
    const status = sp.get("status") || undefined;
    const q = sp.get("q")?.trim() || "";
    const locationId = sp.get("locationId") || undefined;

    if (locationId && !ctx.locationIds.includes(locationId)) return ok([]);
    const locationFilter = locationId ? [locationId] : ctx.locationIds;

    const rows = await prisma.supplierReturn.findMany({
      where: {
        businessId: ctx.session.businessId,
        locationId: { in: locationFilter },
        ...(status ? { status } : {}),
        ...(q
          ? {
              OR: [
                { reference: { contains: q, mode: "insensitive" } },
                { reason: { contains: q, mode: "insensitive" } },
                { supplier: { name: { contains: q, mode: "insensitive" } } },
                {
                  goodsReceipt: {
                    receiptNumber: { contains: q, mode: "insensitive" },
                  },
                },
              ],
            }
          : {}),
      },
      include: {
        supplier: { select: { id: true, name: true } },
        goodsReceipt: { select: { id: true, receiptNumber: true } },
        location: { select: { id: true, name: true, code: true } },
        createdByUser: { select: { name: true } },
        _count: { select: { lines: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 200,
    });

    return ok(
      rows.map((r) => ({
        id: r.id,
        reference: r.reference,
        status: r.status,
        reason: r.reason,
        totalCredit: Number(r.totalCredit),
        appliedToReceipt: Number(r.appliedToReceipt),
        creditNoteAmount: Number(r.creditNoteAmount),
        supplier: r.supplier,
        goodsReceipt: r.goodsReceipt,
        location: r.location,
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

    // Load goods receipt
    const receipt = await prisma.goodsReceipt.findFirst({
      where: {
        id: input.goodsReceiptId,
        businessId: ctx.session.businessId,
      },
      include: {
        lines: {
          include: {
            supplierReturnLines: {
              where: { supplierReturn: { status: "completed" } },
              select: { quantity: true },
            },
          },
        },
      },
    });
    if (!receipt) return fail("Goods receipt not found", 404);
    if (receipt.status !== "confirmed") {
      return fail("Only confirmed receipts can be returned", 400);
    }
    if (!ctx.locationIds.includes(receipt.locationId)) {
      return fail("No access to this branch", 403);
    }

    const lineMap = new Map(receipt.lines.map((l) => [l.id, l]));

    for (const l of input.lines) {
      const sl = lineMap.get(l.goodsReceiptLineId);
      if (!sl) return fail(`Receipt line ${l.goodsReceiptLineId} not found`, 400);
      const alreadyReturned = sl.supplierReturnLines.reduce(
        (s, r) => s + Number(r.quantity),
        0
      );
      const maxReturnable = Number(sl.acceptedQty) - alreadyReturned;
      if (l.quantity > maxReturnable + 0.001) {
        return fail(
          `Line return of ${l.quantity} exceeds remaining returnable ${maxReturnable}`,
          400
        );
      }
    }

    // Increment sequence
    const seqRows = await prisma.$queryRaw<Array<{ supplierReturnSeq: number }>>`
      UPDATE "businesses" SET "supplierReturnSeq" = "supplierReturnSeq" + 1
      WHERE id = ${ctx.session.businessId}
      RETURNING "supplierReturnSeq"
    `;
    if (!seqRows.length) return fail("Business not found", 500);
    const seq = seqRows[0].supplierReturnSeq;
    const reference = `SRN-${String(seq).padStart(6, "0")}`;

    // Create draft
    const created_ = await prisma.supplierReturn.create({
      data: {
        businessId: ctx.session.businessId,
        supplierId: receipt.supplierId,
        goodsReceiptId: receipt.id,
        locationId: receipt.locationId,
        reference,
        status: "draft",
        reason: input.reason,
        notes: input.notes || null,
        createdBy: ctx.session.userId,
      },
    });

    await prisma.supplierReturnLine.createMany({
      data: input.lines.map((l) => {
        const sl = lineMap.get(l.goodsReceiptLineId)!;
        const unitCost = Number(sl.unitCost);
        const qty = Number(l.quantity);
        return {
          supplierReturnId: created_.id,
          goodsReceiptLineId: l.goodsReceiptLineId,
          productVariantId: sl.productVariantId,
          quantity: dec(qty),
          unitCost: dec(unitCost),
          lineCredit: dec(qty * unitCost),
          notes: l.notes || null,
        };
      }),
    });

    await writeAudit({
      businessId: ctx.session.businessId,
      userId: ctx.session.userId,
      action: "supplier_return.create",
      entityType: "SupplierReturn",
      entityId: created_.id,
      afterData: { reference, goodsReceiptId: receipt.id },
    });

    return created({ id: created_.id, reference });
  } catch (e) {
    return handleError(e);
  }
}
