import { NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { getAuthContext, requirePermission } from "@/lib/rbac";
import { writeAudit } from "@/lib/audit";
import { createOrder, OrderError } from "@/lib/orders";
import { createOrderSchema } from "@/lib/validation";
import { ok, created, fail, handleError } from "@/lib/api";

export async function GET(req: NextRequest) {
  try {
    const ctx = await getAuthContext();
    if (!ctx) return fail("Unauthorized", 401);
    if (!ctx.permissions.has("orders.view")) return fail("Forbidden", 403);

    const q = req.nextUrl.searchParams.get("q")?.trim() || "";
    const status = req.nextUrl.searchParams.get("status") || undefined;
    const customerId = req.nextUrl.searchParams.get("customerId") || undefined;

    const orders = await prisma.order.findMany({
      where: {
        businessId: ctx.session.businessId,
        ...(status ? { status } : {}),
        ...(customerId ? { customerId } : {}),
        ...(q
          ? {
              OR: [
                { orderNumber: { contains: q, mode: "insensitive" } },
                { customer: { name: { contains: q, mode: "insensitive" } } },
              ],
            }
          : {}),
      },
      include: {
        customer: { select: { id: true, name: true, phone: true } },
        _count: { select: { lines: true, purchaseLinks: true, deliveries: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 200,
    });

    return ok(
      orders.map((o) => ({
        id: o.id,
        orderNumber: o.orderNumber,
        status: o.status,
        customer: o.customer,
        destinationState: o.destinationState,
        expectedDeliveryDate: o.expectedDeliveryDate,
        sellingSubtotal: Number(o.sellingSubtotal),
        invoiceTotal: Number(o.invoiceTotal),
        supplierCostTotal: Number(o.supplierCostTotal),
        grossProfit: Number(o.grossProfit),
        cashIn: Number(o.cashIn),
        cashOut: Number(o.cashOut),
        linesCount: o._count.lines,
        purchaseLinksCount: o._count.purchaseLinks,
        deliveriesCount: o._count.deliveries,
        createdAt: o.createdAt,
      }))
    );
  } catch (e) {
    return handleError(e);
  }
}

export async function POST(req: NextRequest) {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "orders.create");

    const body = await req.json();
    const input = createOrderSchema.parse(body);

    try {
      const result = await prisma.$transaction(async (tx) =>
        createOrder(tx, {
          businessId: ctx.session.businessId,
          customerId: input.customerId,
          userId: ctx.session.userId,
          expectedDeliveryDate: input.expectedDeliveryDate
            ? new Date(input.expectedDeliveryDate)
            : null,
          destinationState: input.destinationState ?? null,
          destinationAddress: input.destinationAddress ?? null,
          deliveryBillingMode: input.deliveryBillingMode,
          notes: input.notes ?? null,
        })
      );

      await writeAudit({
        businessId: ctx.session.businessId,
        userId: ctx.session.userId,
        action: "order.create",
        entityType: "Order",
        entityId: result.id,
        afterData: {
          orderNumber: result.orderNumber,
          customerId: input.customerId,
        },
      });

      return created(result);
    } catch (e) {
      if (e instanceof OrderError) return fail(e.message, e.status);
      throw e;
    }
  } catch (e) {
    return handleError(e);
  }
}
