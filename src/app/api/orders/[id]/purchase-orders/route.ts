import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getAuthContext, requirePermission } from "@/lib/rbac";
import { writeAudit } from "@/lib/audit";
import { createPurchaseOrderForOrder, OrderLinkError } from "@/lib/order-purchase-links";
import { ok, created, fail, handleError } from "@/lib/api";

const createSchema = z.object({
  supplierId: z.string().uuid(),
  notes: z.string().optional().nullable(),
  lines: z
    .array(
      z.object({
        productVariantId: z.string().uuid(),
        orderedQty: z.coerce.number().positive(),
        unitCost: z.coerce.number().nonnegative(),
        notes: z.string().optional().nullable(),
      })
    )
    .min(1),
});

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await getAuthContext();
    if (!ctx) return fail("Unauthorized", 401);
    if (!ctx.permissions.has("orders.view") && !ctx.permissions.has("purchase.view")) {
      return fail("Forbidden", 403);
    }

    const { id } = await params;

    const order = await prisma.order.findFirst({
      where: { id, businessId: ctx.session.businessId },
      select: { id: true },
    });
    if (!order) return fail("Order not found", 404);

    const pos = await prisma.purchaseOrder.findMany({
      where: { orderId: id, businessId: ctx.session.businessId },
      include: {
        supplier: { select: { id: true, name: true } },
        destinationLocation: { select: { id: true, name: true } },
        lines: { select: { id: true, orderedQty: true, unitCost: true } },
        _count: { select: { goodsReceipts: true } },
      },
      orderBy: { createdAt: "asc" },
    });

    return ok(
      pos.map((po) => {
        const totalCost = po.lines.reduce(
          (s, l) => s + Number(l.orderedQty) * Number(l.unitCost),
          0
        );
        return {
          id: po.id,
          orderNumber: po.orderNumber,
          status: po.status,
          supplier: po.supplier,
          destination: po.destinationLocation,
          linesCount: po.lines.length,
          totalCost,
          receiptsCount: po._count.goodsReceipts,
          notes: po.notes,
          createdAt: po.createdAt,
          approvedAt: po.approvedAt,
        };
      })
    );
  } catch (e) {
    return handleError(e);
  }
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "orders.link_purchase");

    const { id } = await params;
    const input = createSchema.parse(await req.json());

    try {
      const result = await prisma.$transaction(async (tx) =>
        createPurchaseOrderForOrder(tx, {
          businessId: ctx.session.businessId,
          orderId: id,
          supplierId: input.supplierId,
          userId: ctx.session.userId,
          notes: input.notes ?? null,
          lines: input.lines.map((l) => ({
            productVariantId: l.productVariantId,
            orderedQty: l.orderedQty,
            unitCost: l.unitCost,
            notes: l.notes ?? null,
          })),
        })
      );

      await writeAudit({
        businessId: ctx.session.businessId,
        userId: ctx.session.userId,
        action: "order.link_purchase",
        entityType: "Order",
        entityId: id,
        afterData: {
          purchaseOrderId: result.id,
          orderNumber: result.orderNumber,
          linesCount: result.linesCount,
        },
      });

      return created(result);
    } catch (e) {
      if (e instanceof OrderLinkError) return fail(e.message, e.status);
      throw e;
    }
  } catch (e) {
    return handleError(e);
  }
}
