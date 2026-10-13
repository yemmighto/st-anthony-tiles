import Link from "next/link";
import { prisma } from "@/lib/db";
import { requirePagePermission } from "@/lib/rbac-server";
import UsersClient from "./users-client";
import styles from "./users.module.css";

export default async function UsersPage() {
  const ctx = await requirePagePermission("users.view");

  const users = await prisma.user.findMany({
    where: { businessId: ctx.session.businessId },
    include: {
      userRoles: { include: { role: { select: { name: true } } } },
      locationAccess: {
        include: { location: { select: { name: true, code: true } } },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  const rows = users.map((u) => ({
    id: u.id,
    name: u.name,
    email: u.email,
    status: u.status,
    lastLoginAt: u.lastLoginAt?.toISOString() ?? null,
    roles: u.userRoles.map((r) => r.role.name),
    branches: u.locationAccess.map((l) => l.location.code),
  }));

  const canManage = ctx.permissions.has("users.manage");

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div>
          <h1 className={styles.title}>Users</h1>
          <p className={styles.subtitle}>
            {rows.length} user{rows.length === 1 ? "" : "s"} in this business
          </p>
        </div>
        {canManage && (
          <Link href="/admin/users/new" className={styles.primaryBtn}>
            + New user
          </Link>
        )}
      </div>

      <UsersClient
        users={rows}
        currentUserId={ctx.session.userId}
        canManage={canManage}
      />
    </div>
  );
}
