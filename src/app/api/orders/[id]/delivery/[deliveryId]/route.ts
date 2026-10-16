import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getAuthContext, requirePermission } from "@/lib/rbac";
import { writeAudit } from "@/lib/audit";
import {
  updateOrderDelivery,
  deleteOrderDelivery,
  DeliveryError,
} from "@/lib/order-deliveries";
import { ok, fail, handleError } from "@/lib/api";

const patchSchema = z.object({
  deliveredAt: z.string().optional().nullable(),
  deliveredBy: z.string().optional().nullable(),
  deliveredByPhone: z.string().optional().nullable(),
  deliveryCostPaidByUs: z.coerce.number().nonnegative().optional(),
  deliveryBilledToCustomer: z.coerce.number().nonnegative().optional(),
  deliveryPaidBy: z.enum(["us", "customer"]).optional(),
  proofNotes: z.string().optional().nullable(),
});

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string; deliveryId: string }> }
) {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "orders.record_delivery");

    const { id, deliveryId } = await params;
    const input = patchSchema.parse(await req.json());

    try {
      await prisma.$transaction(async (tx) =>
        updateOrderDelivery(tx, {
          businessId: ctx.session.businessId,
          orderId: id,
          deliveryId,
          userId: ctx.session.userId,
          deliveredAt:
            input.deliveredAt === undefined
              ? undefined
              : input.deliveredAt
              ? new Date(input.deliveredAt)
              : null,
          deliveredBy:
            input.deliveredBy === undefined ? undefined : input.deliveredBy,
          deliveredByPhone:
            input.deliveredByPhone === undefined ? undefined : input.deliveredByPhone,
          deliveryCostPaidByUs: input.deliveryCostPaidByUs,
          deliveryBilledToCustomer: input.deliveryBilledToCustomer,
          deliveryPaidBy: input.deliveryPaidBy,
          proofNotes: input.proofNotes === undefined ? undefined : input.proofNotes,
        })
      );

      await writeAudit({
        businessId: ctx.session.businessId,
        userId: ctx.session.userId,
        action: "order.update_delivery",
        entityType: "Order",
        entityId: id,
        afterData: { deliveryId, ...input },
      });

      return ok({ success: true });
    } catch (e) {
      if (e instanceof DeliveryError) return fail(e.message, e.status);
      throw e;
    }
  } catch (e) {
    return handleError(e);
  }
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string; deliveryId: string }> }
) {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "orders.record_delivery");

    const { id, deliveryId } = await params;

    try {
      await prisma.$transaction(async (tx) =>
        deleteOrderDelivery(tx, {
          businessId: ctx.session.businessId,
          orderId: id,
          deliveryId,
        })
      );

      await writeAudit({
        businessId: ctx.session.businessId,
        userId: ctx.session.userId,
        action: "order.delete_delivery",
        entityType: "Order",
        entityId: id,
        beforeData: { deliveryId },
      });

      return ok({ success: true });
    } catch (e) {
      if (e instanceof DeliveryError) return fail(e.message, e.status);
      throw e;
    }
  } catch (e) {
    return handleError(e);
  }
}
