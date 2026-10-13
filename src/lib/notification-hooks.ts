import { Prisma, PrismaClient } from "@prisma/client";
import { createNotification, notifyPermission } from "@/lib/notifications";

type Tx = PrismaClient | Prisma.TransactionClient;

/**
 * After a sale (or any stock deduction), check whether the moved variants
 * dropped below their reorder level at that location. Notify everyone who
 * can view inventory in that business.
 */
export async function notifyLowStockAfterMovement(
  prisma: Tx,
  businessId: string,
  locationId: string,
  variantIds: string[]
) {
  if (variantIds.length === 0) return;

  // Fetch current balances + reorder levels
  const balances = await prisma.inventoryBalance.findMany({
    where: {
      locationId,
      productVariantId: { in: variantIds },
    },
    include: {
      productVariant: {
        select: {
          sku: true,
          baseUnit: true,
          reorderLevel: true,
          product: { select: { name: true } },
        },
      },
      location: { select: { name: true } },
    },
  });

  for (const b of balances) {
    const onHand = Number(b.onHandQty);
    const reorder = b.productVariant.reorderLevel ?? 0;
    if (reorder <= 0) continue;         // no threshold configured
    if (onHand > reorder) continue;     // still above
    if (onHand <= 0) {
      // out of stock — always notify
      await notifyPermission(prisma as PrismaClient, {
        businessId,
        permissionKey: "inventory.view",
        type: "out_of_stock",
        title: `Out of stock: ${b.productVariant.product.name}`,
        message: `${b.productVariant.sku} is now at ${onHand} ${b.productVariant.baseUnit} at ${b.location.name}.`,
        link: `/inventory?locationId=${locationId}&q=${encodeURIComponent(b.productVariant.sku)}`,
      });
    } else {
      await notifyPermission(prisma as PrismaClient, {
        businessId,
        permissionKey: "inventory.view",
        type: "low_stock",
        title: `Low stock: ${b.productVariant.product.name}`,
        message: `${b.productVariant.sku} is at ${onHand} ${b.productVariant.baseUnit} (reorder ${reorder}) at ${b.location.name}.`,
        link: `/inventory?locationId=${locationId}&q=${encodeURIComponent(b.productVariant.sku)}`,
      });
    }
  }
}

/**
 * Notify the destination branch that a transfer has been dispatched
 * and is waiting to be received.
 */
export async function notifyTransferDispatched(
  prisma: Tx,
  params: {
    businessId: string;
    transferId: string;
    transferNumber: string;
    sourceName: string;
    destinationLocationId: string;
  }
) {
  // Find users with transfer.receive at the destination
  const users = await prisma.user.findMany({
    where: {
      businessId: params.businessId,
      status: "active",
      locationAccess: {
        some: { locationId: params.destinationLocationId },
      },
      userRoles: {
        some: {
          role: {
            rolePermissions: {
              some: { permission: { key: "transfer.receive" } },
            },
          },
        },
      },
    },
    select: { id: true },
  });

  for (const u of users) {
    await createNotification(prisma, {
      businessId: params.businessId,
      userId: u.id,
      type: "transfer_pending",
      title: `Transfer ${params.transferNumber} awaiting receipt`,
      message: `${params.sourceName} dispatched stock to your branch.`,
      link: `/transfers/${params.transferId}`,
    });
  }
}

/**
 * Notify source-side users that the destination has received (partially or fully).
 */
export async function notifyTransferReceived(
  prisma: Tx,
  params: {
    businessId: string;
    transferId: string;
    transferNumber: string;
    destinationName: string;
    hasDiscrepancy: boolean;
    sourceLocationId: string;
  }
) {
  const users = await prisma.user.findMany({
    where: {
      businessId: params.businessId,
      status: "active",
      locationAccess: {
        some: { locationId: params.sourceLocationId },
      },
    },
    select: { id: true },
  });

  for (const u of users) {
    await createNotification(prisma, {
      businessId: params.businessId,
      userId: u.id,
      type: params.hasDiscrepancy ? "transfer_discrepancy" : "transfer_pending",
      title: params.hasDiscrepancy
        ? `Discrepancy on transfer ${params.transferNumber}`
        : `Transfer ${params.transferNumber} received`,
      message: params.hasDiscrepancy
        ? `${params.destinationName} received less than dispatched. Resolve the discrepancy.`
        : `${params.destinationName} confirmed receipt.`,
      link: `/transfers/${params.transferId}`,
    });
  }
}

/**
 * Notify managers when a shift closes with a cash variance.
 */
export async function notifyShiftVariance(
  prisma: Tx,
  params: {
    businessId: string;
    locationId: string;
    shiftId: string;
    shiftNumber: string;
    cashierName: string;
    variance: number;
  }
) {
  if (Math.abs(params.variance) < 0.01) return;

  await notifyPermission(prisma as PrismaClient, {
    businessId: params.businessId,
    permissionKey: "shift.review",
    type: "shift_variance",
    title: `Shift ${params.shiftNumber} closed with variance`,
    message: `${params.cashierName} closed shift with ${params.variance > 0 ? "over" : "short"} ₦${Math.abs(params.variance).toLocaleString()}.`,
    link: `/shifts/${params.shiftId}`,
  });
}

/**
 * Notify approvers about a new item that needs review.
 */
export async function notifyApprovalNeeded(
  prisma: Tx,
  params: {
    businessId: string;
    permissionKey: string;
    type: "approval_needed" | "credit_limit";
    title: string;
    message: string;
    link: string;
  }
) {
  await notifyPermission(prisma as PrismaClient, {
    businessId: params.businessId,
    permissionKey: params.permissionKey,
    type: params.type,
    title: params.title,
    message: params.message,
    link: params.link,
  });
}
