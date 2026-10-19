"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import styles from "./users.module.css";

type UserRow = {
  id: string;
  name: string;
  email: string;
  status: string;
  lastLoginAt: string | null;
  roles: string[];
  branches: string[];
};

export default function UsersClient({
  users,
  currentUserId,
  canManage,
}: {
  users: UserRow[];
  currentUserId: string;
  canManage: boolean;
}) {
  const router = useRouter();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function toggleStatus(user: UserRow) {
    const nextStatus = user.status === "active" ? "disabled" : "active";
    const verb = nextStatus === "disabled" ? "Disable" : "Enable";

    if (
      !confirm(
        `${verb} account for ${user.name} (${user.email})?` +
          (nextStatus === "disabled"
            ? "\n\nThey will be signed out immediately on their next request."
            : "")
      )
    ) {
      return;
    }

    setError(null);
    setBusyId(user.id);

    try {
      const res = await fetch(`/api/users/${user.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      const json = await res.json();
      setBusyId(null);

      if (!res.ok) {
        setError(json?.error?.message || `Failed to ${verb.toLowerCase()} user`);
        return;
      }
      router.refresh();
    } catch {
      setBusyId(null);
      setError("Network error. Try again.");
    }
  }

  return (
    <>
      {error && (
        <div
          style={{
            background: "var(--color-danger-bg)",
            color: "var(--color-danger-fg)",
            padding: 12,
            borderRadius: 10,
            marginBottom: 16,
            fontSize: 13,
          }}
        >
          {error}
        </div>
      )}

      {users.length === 0 ? (
        <div className={styles.emptyState}>No users yet.</div>
      ) : (
        <table className={styles.table}>
          <thead>
            <tr>
              <th>Name</th>
              <th>Email</th>
              <th>Roles</th>
              <th>Branches</th>
              <th>Status</th>
              <th>Last login</th>
              {canManage && <th style={{ textAlign: "right" }}>Actions</th>}
            </tr>
          </thead>
          <tbody>
            {users.map((u) => {
              const isSelf = u.id === currentUserId;
              const isActive = u.status === "active";

              return (
                <tr key={u.id}>
                  <td>
                    <span style={{ fontWeight: 500 }}>{u.name}</span>
                    {isSelf && <span className={styles.self}>(you)</span>}
                  </td>
                  <td className={styles.muted}>{u.email}</td>
                  <td>{u.roles.join(", ") || "—"}</td>
                  <td>
                    {u.branches.length === 0
                      ? "—"
                      : u.branches.length >= 4
                      ? "All branches"
                      : u.branches.join(", ")}
                  </td>
                  <td>
                    <span
                      className={`${styles.badge} ${
                        isActive ? styles.badgeActive : styles.badgeDisabled
                      }`}
                    >
                      {u.status}
                    </span>
                  </td>
                  <td className={styles.muted}>
                    {u.lastLoginAt
                      ? new Date(u.lastLoginAt).toLocaleString("en-NG", {
                          dateStyle: "medium",
                          timeStyle: "short",
                        })
                      : "Never"}
                  </td>
                  {canManage && (
                    <td>
                      <div className={styles.rowActions}>
                        <Link
                          href={`/admin/users/${u.id}/edit`}
                          className={styles.smallBtn}
                          style={{
                            textDecoration: "none",
                            background: "var(--color-surface-alt)",
                            color: "var(--color-text)",
                            border: "1px solid var(--color-border)",
                          }}
                        >
                          Edit
                        </Link>
                        {isSelf ? (
                          <span className={styles.muted} style={{ fontSize: 11 }}>
                            Cannot disable yourself
                          </span>
                        ) : (
                          <button
                            className={`${styles.smallBtn} ${
                              isActive ? styles.dangerBtn : styles.successBtn
                            }`}
                            onClick={() => toggleStatus(u)}
                            disabled={busyId === u.id}
                          >
                            {busyId === u.id
                              ? "…"
                              : isActive
                              ? "Disable"
                              : "Enable"}
                          </button>
                        )}
                      </div>
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </>
  );
}
