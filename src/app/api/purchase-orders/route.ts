import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getAuthContext, requirePermission } from "@/lib/rbac";
import { writeAudit } from "@/lib/audit";
import { ok, created, fail, handleError } from "@/lib/api";
import { dec } from "@/lib/money";

const createSchema = z.object({
  supplierId: z.string().uuid(),
  destinationLocationId: z.string().uuid(),
  notes: z.string().optional(),
  lines: z
    .array(
      z.object({
        productVariantId: z.string().uuid(),
        orderedQty: z.coerce.number().positive(),
        unitCost: z.coerce.number().nonnegative(),
        notes: z.string().optional(),
      })
    )
    .min(1),
});

export async function GET(req: NextRequest) {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "purchase.view");

    const status = req.nextUrl.searchParams.get("status") || undefined;
    const supplierId = req.nextUrl.searchParams.get("supplierId") || undefined;

    const pos = await prisma.purchaseOrder.findMany({
      where: {
        businessId: ctx.session.businessId,
        ...(status ? { status } : {}),
        ...(supplierId ? { supplierId } : {}),
      },
      include: {
        supplier: { select: { id: true, name: true } },
        destinationLocation: { select: { id: true, name: true } },
        lines: { select: { id: true, orderedQty: true } },
        goodsReceipts: { select: { id: true, status: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 200,
    });

    return ok(
      pos.map((po) => ({
        id: po.id,
        orderNumber: po.orderNumber,
        status: po.status,
        supplier: po.supplier,
        destination: po.destinationLocation
          ? { id: po.destinationLocation.id, name: po.destinationLocation.name }
          : null,
        shippingState: po.shippingState,
        shippingAddress: po.shippingAddress,
        linesCount: po.lines.length,
        receiptsCount: po.goodsReceipts.length,
        createdAt: po.createdAt,
        approvedAt: po.approvedAt,
      }))
    );
  } catch (e) {
    return handleError(e);
  }
}

export async function POST(req: NextRequest) {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "purchase.create");

    const input = createSchema.parse(await req.json());

    // Validate supplier + destination belong to this business
    const [supplier, destination] = await Promise.all([
      prisma.supplier.findFirst({ where: { id: input.supplierId, businessId: ctx.session.businessId } }),
      prisma.location.findFirst({ where: { id: input.destinationLocationId, businessId: ctx.session.businessId } }),
    ]);
    if (!supplier) return fail("Supplier not found", 404);
    if (!destination) return fail("Destination location not found", 404);
    if (!ctx.locationIds.includes(destination.id)) return fail("No access to destination branch", 403);

    // Increment PO sequence
    const seqRows = await prisma.$queryRaw<Array<{ poSeq: number }>>`
      UPDATE "businesses" SET "poSeq" = "poSeq" + 1
      WHERE id = ${ctx.session.businessId}
      RETURNING "poSeq"
    `;
    if (!seqRows.length) return fail("Business not found", 500);
    const seq = seqRows[0].poSeq;
    const orderNumber = `PO-${String(seq).padStart(6, "0")}`;

    // Verify variants
    const variantIds = input.lines.map((l) => l.productVariantId);
    const variants = await prisma.productVariant.findMany({
      where: { id: { in: variantIds }, product: { businessId: ctx.session.businessId } },
      select: { id: true },
    });
    if (variants.length !== new Set(variantIds).size) {
      return fail("One or more product variants are invalid", 400);
    }

    const po = await prisma.purchaseOrder.create({
      data: {
        businessId: ctx.session.businessId,
        supplierId: input.supplierId,
        destinationLocationId: input.destinationLocationId,
        orderNumber,
        status: "draft",
        notes: input.notes || null,
        createdBy: ctx.session.userId,
        lines: {
          create: input.lines.map((l) => ({
            productVariantId: l.productVariantId,
            orderedQty: dec(l.orderedQty),
            unitCost: dec(l.unitCost),
            notes: l.notes || null,
          })),
        },
      },
    });

    await writeAudit({
      businessId: ctx.session.businessId,
      userId: ctx.session.userId,
      action: "purchase_order.create",
      entityType: "PurchaseOrder",
      entityId: po.id,
      afterData: { orderNumber, supplierId: input.supplierId },
    });

    return created({ id: po.id, orderNumber });
  } catch (e) {
    return handleError(e);
  }
}
