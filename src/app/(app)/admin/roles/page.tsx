import Link from "next/link";
import { prisma } from "@/lib/db";
import { requirePagePermission } from "@/lib/rbac-server";
import styles from "./roles.module.css";

export default async function RolesPage() {
  const ctx = await requirePagePermission("roles.view");

  const roles = await prisma.role.findMany({
    where: { businessId: ctx.session.businessId },
    include: {
      _count: { select: { rolePermissions: true, userRoles: true } },
    },
    orderBy: { name: "asc" },
  });

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div>
          <h1 className={styles.title}>Roles</h1>
          <p className={styles.subtitle}>{roles.length} role{roles.length === 1 ? "" : "s"}</p>
        </div>
      </div>

      <table className={styles.table}>
        <thead>
          <tr>
            <th>Role</th>
            <th>Description</th>
            <th>Permissions</th>
            <th>Users</th>
            <th>Type</th>
          </tr>
        </thead>
        <tbody>
          {roles.map((r) => (
            <tr key={r.id}>
              <td>
                <Link href={`/admin/roles/${r.id}`} className={styles.link}>
                  {r.name}
                </Link>
              </td>
              <td className={styles.muted}>{r.description || "—"}</td>
              <td>{r._count.rolePermissions}</td>
              <td>{r._count.userRoles}</td>
              <td>{r.isSystem ? <span className={styles.badge}>system</span> : "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
