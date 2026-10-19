"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import styles from "./branches.module.css";

type Branch = {
  id: string;
  name: string;
  code: string;
  type: string;
  address: string | null;
  status: string;
  userCount: number;
};

export default function BranchesClient({
  canManage,
  branches,
}: {
  canManage: boolean;
  branches: Branch[];
}) {
  const router = useRouter();
  const [createOpen, setCreateOpen] = useState(false);
  const [editingBranch, setEditingBranch] = useState<Branch | null>(null);

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div>
          <h1 className={styles.title}>Branches & Locations</h1>
          <p className={styles.subtitle}>
            {branches.length} location{branches.length === 1 ? "" : "s"} in this business
          </p>
        </div>
        {canManage && (
          <button className={styles.primaryBtn} onClick={() => setCreateOpen(true)}>
            + New branch
          </button>
        )}
      </div>

      <table className={styles.table}>
        <thead>
          <tr>
            <th>Name</th>
            <th>Code</th>
            <th>Type</th>
            <th>Address</th>
            <th>Users</th>
            <th>Status</th>
            {canManage && <th style={{ width: 90 }}></th>}
          </tr>
        </thead>
        <tbody>
          {branches.map((b) => (
            <tr key={b.id}>
              <td>{b.name}</td>
              <td><span className={styles.code}>{b.code}</span></td>
              <td>{b.type}</td>
              <td>{b.address || "—"}</td>
              <td>{b.userCount}</td>
              <td>
                <span className={`${styles.badge} ${b.status === "active" ? styles.badgeActive : ""}`}>
                  {b.status}
                </span>
              </td>
              {canManage && (
                <td style={{ textAlign: "right" }}>
                  <button
                    className={styles.secondaryBtn}
                    style={{ padding: "4px 10px", fontSize: 12 }}
                    onClick={() => setEditingBranch(b)}
                  >
                    Edit
                  </button>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>

      {createOpen && (
        <BranchModal
          onClose={() => setCreateOpen(false)}
          onSaved={() => {
            setCreateOpen(false);
            router.refresh();
          }}
        />
      )}
      {editingBranch && (
        <BranchModal
          initial={editingBranch}
          onClose={() => setEditingBranch(null)}
          onSaved={() => {
            setEditingBranch(null);
            router.refresh();
          }}
        />
      )}
    </div>
  );
}

function BranchModal({
  initial,
  onClose,
  onSaved,
}: {
  initial?: Branch;
  onClose: () => void;
  onSaved: () => void;
}) {
  const isEdit = !!initial;
  const [name, setName] = useState(initial?.name ?? "");
  const [code, setCode] = useState(initial?.code ?? "");
  const [address, setAddress] = useState(initial?.address ?? "");
  const [type, setType] = useState(initial?.type ?? "branch");
  const [status, setStatus] = useState(initial?.status ?? "active");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    const url = isEdit ? `/api/branches/${initial!.id}` : "/api/branches";
    const method = isEdit ? "PATCH" : "POST";
    const body = isEdit
      ? {
          name,
          code: code.toUpperCase(),
          address: address || null,
          type,
          status,
        }
      : {
          name,
          code: code.toUpperCase(),
          address,
          type,
        };

    const res = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const json = await res.json();
    setLoading(false);
    if (!res.ok) {
      setError(json?.error?.message || `Failed to ${isEdit ? "update" : "create"} branch`);
      return;
    }
    onSaved();
  }

  return (
    <div className={styles.overlay} onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className={styles.modal}>
        <h2 className={styles.modalTitle}>{isEdit ? `Edit ${initial!.name}` : "New branch"}</h2>
        {error && <div className={styles.error}>{error}</div>}
        <form onSubmit={submit}>
          <div className={styles.field}>
            <label className={styles.label}>Name</label>
            <input
              className={styles.input}
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div className={styles.field}>
            <label className={styles.label}>Code (uppercase, no spaces)</label>
            <input
              className={styles.input}
              required
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="SHOP-C"
            />
          </div>
          <div className={styles.field}>
            <label className={styles.label}>Type</label>
            <select
              className={styles.select}
              value={type}
              onChange={(e) => setType(e.target.value)}
            >
              <option value="branch">Branch</option>
              <option value="warehouse">Warehouse</option>
              <option value="transit">Transit</option>
            </select>
          </div>
          {isEdit && (
            <div className={styles.field}>
              <label className={styles.label}>Status</label>
              <select
                className={styles.select}
                value={status}
                onChange={(e) => setStatus(e.target.value)}
              >
                <option value="active">Active</option>
                <option value="archived">Archived (hidden from selectors)</option>
              </select>
            </div>
          )}
          <div className={styles.field}>
            <label className={styles.label}>Address (optional)</label>
            <input
              className={styles.input}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
            />
          </div>
          <div className={styles.actions}>
            <button type="button" className={styles.secondaryBtn} onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className={styles.primaryBtn} disabled={loading}>
              {loading ? "Saving…" : isEdit ? "Save changes" : "Create branch"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
