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
  const [open, setOpen] = useState(false);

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
          <button className={styles.primaryBtn} onClick={() => setOpen(true)}>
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
            </tr>
          ))}
        </tbody>
      </table>

      {open && <NewBranchModal onClose={() => setOpen(false)} onCreated={() => { setOpen(false); router.refresh(); }} />}
    </div>
  );
}

function NewBranchModal({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [address, setAddress] = useState("");
  const [type, setType] = useState("branch");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    const res = await fetch("/api/branches", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, code: code.toUpperCase(), address, type }),
    });
    const json = await res.json();
    setLoading(false);
    if (!res.ok) {
      setError(json?.error?.message || "Failed to create branch");
      return;
    }
    onCreated();
  }

  return (
    <div className={styles.overlay} onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className={styles.modal}>
        <h2 className={styles.modalTitle}>New branch</h2>
        {error && <div className={styles.error}>{error}</div>}
        <form onSubmit={submit}>
          <div className={styles.field}>
            <label className={styles.label}>Name</label>
            <input className={styles.input} required value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className={styles.field}>
            <label className={styles.label}>Code (uppercase, no spaces)</label>
            <input className={styles.input} required value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="SHOP-C" />
          </div>
          <div className={styles.field}>
            <label className={styles.label}>Type</label>
            <select className={styles.select} value={type} onChange={(e) => setType(e.target.value)}>
              <option value="branch">Branch</option>
              <option value="warehouse">Warehouse</option>
              <option value="transit">Transit</option>
            </select>
          </div>
          <div className={styles.field}>
            <label className={styles.label}>Address (optional)</label>
            <input className={styles.input} value={address} onChange={(e) => setAddress(e.target.value)} />
          </div>
          <div className={styles.actions}>
            <button type="button" className={styles.secondaryBtn} onClick={onClose}>Cancel</button>
            <button type="submit" className={styles.primaryBtn} disabled={loading}>
              {loading ? "Creating…" : "Create branch"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
