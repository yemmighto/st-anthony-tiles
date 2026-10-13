"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import styles from "./role-edit.module.css";

type Grouped = Record<string, { key: string; description: string }[]>;

export default function RoleEditor({
  roleId,
  roleName,
  roleDescription,
  isSystem,
  canEdit,
  grouped,
  initiallyAssigned,
}: {
  roleId: string;
  roleName: string;
  roleDescription: string | null;
  isSystem: boolean;
  canEdit: boolean;
  grouped: Grouped;
  initiallyAssigned: string[];
}) {
  const router = useRouter();
  const [assigned, setAssigned] = useState<Set<string>>(new Set(initiallyAssigned));
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const total = Object.values(grouped).flat().length;

  function toggle(key: string) {
    if (!canEdit) return;
    const next = new Set(assigned);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    setAssigned(next);
  }

  function toggleCategory(keys: string[], on: boolean) {
    if (!canEdit) return;
    const next = new Set(assigned);
    for (const k of keys) {
      if (on) next.add(k);
      else next.delete(k);
    }
    setAssigned(next);
  }

  async function save() {
    setSaving(true);
    setMessage(null);
    const res = await fetch(`/api/roles/${roleId}/permissions`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ permissionKeys: Array.from(assigned) }),
    });
    const json = await res.json();
    setSaving(false);
    if (!res.ok) {
      setMessage(json?.error?.message || "Failed to save");
      return;
    }
    setMessage(`Saved. ${json.data.permissionCount} permissions assigned.`);
    router.refresh();
  }

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <Link href="/admin/roles" className={styles.back}>← Back to roles</Link>
        <h1 className={styles.title}>{roleName}</h1>
        <p className={styles.subtitle}>
          {roleDescription || "No description"} · {assigned.size} of {total} permissions selected
          {isSystem ? " · system role" : ""}
        </p>
      </div>

      {!canEdit && (
        <div className={styles.notice}>
          You can view this role but cannot modify it. {isSystem ? "System roles are locked." : "Missing roles.manage permission."}
        </div>
      )}

      {message && <div className={styles.notice}>{message}</div>}

      {Object.entries(grouped).map(([category, perms]) => {
        const keys = perms.map((p) => p.key);
        const allOn = keys.every((k) => assigned.has(k));
        return (
          <div key={category} className={styles.category}>
            <div className={styles.categoryHeader}>
              <div className={styles.categoryName}>{category}</div>
              <div className={styles.categoryCount}>
                {keys.filter((k) => assigned.has(k)).length} / {keys.length}
                {canEdit && (
                  <>
                    {" · "}
                    <a
                      href="#"
                      onClick={(e) => { e.preventDefault(); toggleCategory(keys, !allOn); }}
                      style={{ color: "var(--color-primary)" }}
                    >
                      {allOn ? "Deselect all" : "Select all"}
                    </a>
                  </>
                )}
              </div>
            </div>
            <div className={styles.permList}>
              {perms.map((p) => (
                <label key={p.key} className={styles.perm}>
                  <input
                    type="checkbox"
                    checked={assigned.has(p.key)}
                    onChange={() => toggle(p.key)}
                    disabled={!canEdit}
                  />
                  <div>
                    <div className={styles.permKey}>{p.key}</div>
                    <div className={styles.permDesc}>{p.description}</div>
                  </div>
                </label>
              ))}
            </div>
          </div>
        );
      })}

      {canEdit && (
        <div className={styles.actions}>
          <Link href="/admin/roles" className={styles.secondaryBtn}>Done</Link>
          <button className={styles.primaryBtn} onClick={save} disabled={saving}>
            {saving ? "Saving…" : "Save permissions"}
          </button>
        </div>
      )}
    </div>
  );
}
