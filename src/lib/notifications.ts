import { Prisma, PrismaClient } from "@prisma/client";

export type NotificationType =
  | "low_stock"
  | "out_of_stock"
  | "transfer_pending"
  | "transfer_discrepancy"
  | "shift_variance"
  | "credit_limit"
  | "approval_needed"
  | "system";

export type CreateNotificationParams = {
  businessId: string;
  userId: string;
  type: NotificationType;
  title: string;
  message: string;
  link?: string;
};

/**
 * Create a single notification. Best-effort — failures never break the caller.
 */
export async function createNotification(
  prisma: PrismaClient | Prisma.TransactionClient,
  params: CreateNotificationParams
) {
  try {
    return await prisma.notification.create({
      data: {
        businessId: params.businessId,
        userId: params.userId,
        type: params.type,
        title: params.title,
        message: params.message,
        link: params.link ?? null,
      },
    });
  } catch (e) {
    console.error("[notifications] create failed:", e);
    return null;
  }
}

/**
 * Broadcast a notification to every user who has a given permission in this business.
 * Used for things like "approval needed" that should reach managers.
 */
export async function notifyPermission(
  prisma: PrismaClient | Prisma.TransactionClient,
  params: Omit<CreateNotificationParams, "userId"> & { permissionKey: string }
) {
  try {
    const users = await prisma.user.findMany({
      where: {
        businessId: params.businessId,
        status: "active",
        userRoles: {
          some: {
            role: {
              rolePermissions: {
                some: { permission: { key: params.permissionKey } },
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
        type: params.type,
        title: params.title,
        message: params.message,
        link: params.link,
      });
    }
    return users.length;
  } catch (e) {
    console.error("[notifications] broadcast failed:", e);
    return 0;
  }
}

/**
 * Unread count + latest N notifications for a user.
 */
export async function listNotifications(
  prisma: PrismaClient,
  userId: string,
  limit = 20
) {
  const [unreadCount, rows] = await Promise.all([
    prisma.notification.count({ where: { userId, readAt: null } }),
    prisma.notification.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      take: limit,
    }),
  ]);
  return { unreadCount, rows };
}

/**
 * Mark a single notification as read.
 */
export async function markRead(
  prisma: PrismaClient,
  userId: string,
  notificationId: string
) {
  return prisma.notification.updateMany({
    where: { id: notificationId, userId, readAt: null },
    data: { readAt: new Date() },
  });
}

/**
 * Mark all of a user's notifications as read.
 */
export async function markAllRead(prisma: PrismaClient, userId: string) {
  return prisma.notification.updateMany({
    where: { userId, readAt: null },
    data: { readAt: new Date() },
  });
}
