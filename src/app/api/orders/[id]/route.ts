import { NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { getAuthContext, requirePermission } from "@/lib/rbac";
import { writeAudit } from "@/lib/audit";
import { updateOrder, OrderError } from "@/lib/orders";
import { updateOrderSchema } from "@/lib/validation";
import { ok, fail, handleError } from "@/lib/api";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await getAuthContext();
    if (!ctx) return fail("Unauthorized", 401);
    if (!ctx.permissions.has("orders.view")) return fail("Forbidden", 403);

    const { id } = await params;

    const order = await prisma.order.findFirst({
      where: { id, businessId: ctx.session.businessId },
      include: {
        customer: { select: { id: true, name: true, phone: true, email: true, address: true } },
        createdByUser: { select: { name: true } },
        lines: {
          include: {
            productVariant: {
              select: {
                sku: true,
                colour: true,
                size: true,
                baseUnit: true,
                product: { select: { name: true } },
              },
            },
            purchaseLinks: {
              include: {
                purchaseOrder: {
                  select: { id: true, orderNumber: true, supplier: { select: { name: true } } },
                },
              },
            },
          },
          orderBy: { id: "asc" },
        },
      },
    });
    if (!order) return fail("Order not found", 404);

    return ok({
      id: order.id,
      orderNumber: order.orderNumber,
      status: order.status,
      customer: order.customer,
      destinationState: order.destinationState,
      destinationAddress: order.destinationAddress,
      expectedDeliveryDate: order.expectedDeliveryDate,
      deliveredAt: order.deliveredAt,
      deliveryBillingMode: order.deliveryBillingMode,
      sellingSubtotal: Number(order.sellingSubtotal),
      deliveryBilledToCustomer: Number(order.deliveryBilledToCustomer),
      invoiceTotal: Number(order.invoiceTotal),
      supplierCostTotal: Number(order.supplierCostTotal),
      deliveryCostPaidByUs: Number(order.deliveryCostPaidByUs),
      otherExpensesTotal: Number(order.otherExpensesTotal),
      grossProfit: Number(order.grossProfit),
      cashIn: Number(order.cashIn),
      cashOut: Number(order.cashOut),
      notes: order.notes,
      createdBy: order.createdByUser.name,
      createdAt: order.createdAt,
      lines: order.lines.map((l) => ({
        id: l.id,
        productVariantId: l.productVariantId,
        sku: l.productVariant.sku,
        colour: l.productVariant.colour,
        size: l.productVariant.size,
        baseUnit: l.productVariant.baseUnit,
        productName: l.productVariant.product.name,
        quantity: Number(l.quantity),
        sellingUnitPrice: Number(l.sellingUnitPrice),
        lineTotal: Number(l.lineTotal),
        costUnitPrice: l.costUnitPrice ? Number(l.costUnitPrice) : null,
        notes: l.notes,
        purchaseLinks: l.purchaseLinks.map((link) => ({
          id: link.id,
          quantityLinked: Number(link.quantityLinked),
          costPerUnit: Number(link.costPerUnit),
          purchaseOrder: link.purchaseOrder,
        })),
      })),
    });
  } catch (e) {
    return handleError(e);
  }
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "orders.edit");

    const { id } = await params;
    const body = await req.json();
    const input = updateOrderSchema.parse(body);

    try {
      await prisma.$transaction(async (tx) => {
        await updateOrder(tx, {
          businessId: ctx.session.businessId,
          orderId: id,
          expectedDeliveryDate:
            input.expectedDeliveryDate === undefined
              ? undefined
              : input.expectedDeliveryDate
              ? new Date(input.expectedDeliveryDate)
              : null,
          destinationState:
            input.destinationState === undefined ? undefined : input.destinationState,
          destinationAddress:
            input.destinationAddress === undefined ? undefined : input.destinationAddress,
          deliveryBillingMode: input.deliveryBillingMode,
          notes: input.notes === undefined ? undefined : input.notes,
        });
      });

      await writeAudit({
        businessId: ctx.session.businessId,
        userId: ctx.session.userId,
        action: "order.update",
        entityType: "Order",
        entityId: id,
        afterData: input,
      });

      return ok({ success: true });
    } catch (e) {
      if (e instanceof OrderError) return fail(e.message, e.status);
      throw e;
    }
  } catch (e) {
    return handleError(e);
  }
}
