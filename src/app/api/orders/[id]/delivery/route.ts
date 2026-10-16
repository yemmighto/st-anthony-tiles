import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getAuthContext, requirePermission } from "@/lib/rbac";
import { writeAudit } from "@/lib/audit";
import { recordOrderDelivery, DeliveryError } from "@/lib/order-deliveries";
import { ok, created, fail, handleError } from "@/lib/api";

const recordSchema = z.object({
  deliveredAt: z.string().optional().nullable(),
  deliveredBy: z.string().optional().nullable(),
  deliveredByPhone: z.string().optional().nullable(),
  deliveryCostPaidByUs: z.coerce.number().nonnegative(),
  deliveryBilledToCustomer: z.coerce.number().nonnegative().default(0),
  deliveryPaidBy: z.enum(["us", "customer"]).default("us"),
  proofNotes: z.string().optional().nullable(),
});

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await getAuthContext();
    if (!ctx) return fail("Unauthorized", 401);
    if (!ctx.permissions.has("orders.view")) return fail("Forbidden", 403);

    const { id } = await params;

    const order = await prisma.order.findFirst({
      where: { id, businessId: ctx.session.businessId },
      select: { id: true },
    });
    if (!order) return fail("Order not found", 404);

    const deliveries = await prisma.orderDelivery.findMany({
      where: { orderId: id },
      include: {
        recordedByUser: { select: { name: true } },
      },
      orderBy: { createdAt: "desc" },
    });

    return ok(
      deliveries.map((d) => ({
        id: d.id,
        deliveryNumber: d.deliveryNumber,
        status: d.status,
        deliveredAt: d.deliveredAt,
        deliveredBy: d.deliveredBy,
        deliveredByPhone: d.deliveredByPhone,
        destinationState: d.destinationState,
        destinationAddress: d.destinationAddress,
        deliveryCostPaidByUs: Number(d.deliveryCostPaidByUs),
        deliveryBilledToCustomer: Number(d.deliveryBilledToCustomer),
        deliveryPaidBy: d.deliveryPaidBy,
        proofNotes: d.proofNotes,
        recordedBy: d.recordedByUser.name,
        createdAt: d.createdAt,
      }))
    );
  } catch (e) {
    return handleError(e);
  }
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "orders.record_delivery");

    const { id } = await params;
    const input = recordSchema.parse(await req.json());

    try {
      const result = await prisma.$transaction(async (tx) =>
        recordOrderDelivery(tx, {
          businessId: ctx.session.businessId,
          orderId: id,
          userId: ctx.session.userId,
          deliveredAt: input.deliveredAt ? new Date(input.deliveredAt) : null,
          deliveredBy: input.deliveredBy ?? null,
          deliveredByPhone: input.deliveredByPhone ?? null,
          deliveryCostPaidByUs: input.deliveryCostPaidByUs,
          deliveryBilledToCustomer: input.deliveryBilledToCustomer,
          deliveryPaidBy: input.deliveryPaidBy,
          proofNotes: input.proofNotes ?? null,
        })
      );

      await writeAudit({
        businessId: ctx.session.businessId,
        userId: ctx.session.userId,
        action: "order.record_delivery",
        entityType: "Order",
        entityId: id,
        afterData: {
          deliveryId: result.id,
          deliveryNumber: result.deliveryNumber,
          deliveryCostPaidByUs: input.deliveryCostPaidByUs,
          deliveryBilledToCustomer: input.deliveryBilledToCustomer,
        },
      });

      return created(result);
    } catch (e) {
      if (e instanceof DeliveryError) return fail(e.message, e.status);
      throw e;
    }
  } catch (e) {
    return handleError(e);
  }
}
