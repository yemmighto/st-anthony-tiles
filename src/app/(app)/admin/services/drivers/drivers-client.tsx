"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import styles from "../services.module.css";

type Driver = {
  id: string;
  name: string;
  phone: string | null;
  licenseNumber: string | null;
  address: string | null;
  status: string;
  notes: string | null;
  tripCount: number;
};

export default function DriversClient({
  canManage,
  drivers,
}: {
  canManage: boolean;
  drivers: Driver[];
}) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Driver | null>(null);

  const filtered = useMemo(() => {
    return drivers.filter((d) => {
      if (statusFilter && d.status !== statusFilter) return false;
      if (!q) return true;
      const search = q.toLowerCase();
      return (
        d.name.toLowerCase().includes(search) ||
        (d.phone ?? "").toLowerCase().includes(search) ||
        (d.licenseNumber ?? "").toLowerCase().includes(search)
      );
    });
  }, [drivers, q, statusFilter]);

  function openCreate() {
    setEditing(null);
    setModalOpen(true);
  }
  function openEdit(d: Driver) {
    setEditing(d);
    setModalOpen(true);
  }

  async function handleDelete(d: Driver) {
    if (!confirm(`Delete driver "${d.name}"?`)) return;
    const res = await fetch(`/api/drivers/${d.id}`, { method: "DELETE" });
    const json = await res.json();
    if (!res.ok) {
      alert(json?.error?.message || "Failed to delete");
      return;
    }
    router.refresh();
  }

  function statusBadgeClass(status: string) {
    return status === "active"
      ? `${styles.badge} ${styles.badgeActive}`
      : `${styles.badge} ${styles.badgeInactive}`;
  }

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div>
          <h1 className={styles.title}>Drivers</h1>
          <p className={styles.subtitle}>
            {drivers.length} driver{drivers.length === 1 ? "" : "s"} registered
          </p>
        </div>
        {canManage && (
          <button className={styles.primaryBtn} onClick={openCreate}>
            + New driver
          </button>
        )}
      </div>

      <div className={styles.filters}>
        <input
          className={styles.search}
          placeholder="Search by name, phone, license…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <select
          className={styles.select}
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          <option value="">All statuses</option>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
        </select>
      </div>

      {filtered.length === 0 ? (
        <div className={styles.emptyState}>
          {drivers.length === 0
            ? "No drivers registered yet." + (canManage ? " Click + New driver to start." : "")
            : "No drivers match your filters."}
        </div>
      ) : (
        <table className={styles.table}>
          <thead>
            <tr>
              <th>Name</th>
              <th>Phone</th>
              <th>License</th>
              <th>Address</th>
              <th className={styles.num}>Trips</th>
              <th>Status</th>
              {canManage && <th style={{ width: 130 }}></th>}
            </tr>
          </thead>
          <tbody>
            {filtered.map((d) => (
              <tr key={d.id}>
                <td style={{ fontWeight: 500 }}>{d.name}</td>
                <td className={styles.muted}>{d.phone || "—"}</td>
                <td className={styles.muted}>
                  {d.licenseNumber ? <span className={styles.code}>{d.licenseNumber}</span> : "—"}
                </td>
                <td className={styles.muted}>{d.address || "—"}</td>
                <td className={styles.num}>{d.tripCount}</td>
                <td>
                  <span className={statusBadgeClass(d.status)}>{d.status}</span>
                </td>
                {canManage && (
                  <td className={styles.num}>
                    <div className={styles.rowActions}>
                      <button
                        className={styles.secondaryBtn}
                        style={{ padding: "4px 10px", fontSize: 12 }}
                        onClick={() => openEdit(d)}
                      >
                        Edit
                      </button>
                      <button
                        className={styles.iconBtn}
                        onClick={() => handleDelete(d)}
                        title="Delete"
                      >
                        ×
                      </button>
                    </div>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {modalOpen && (
        <DriverModal
          initial={editing}
          onClose={() => setModalOpen(false)}
          onSaved={() => {
            setModalOpen(false);
            router.refresh();
          }}
        />
      )}
    </div>
  );
}

function DriverModal({
  initial,
  onClose,
  onSaved,
}: {
  initial: Driver | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const isEdit = !!initial;
  const [name, setName] = useState(initial?.name ?? "");
  const [phone, setPhone] = useState(initial?.phone ?? "");
  const [licenseNumber, setLicenseNumber] = useState(initial?.licenseNumber ?? "");
  const [address, setAddress] = useState(initial?.address ?? "");
  const [status, setStatus] = useState(initial?.status ?? "active");
  const [notes, setNotes] = useState(initial?.notes ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);

    const body = {
      name: name.trim(),
      phone: phone.trim() || null,
      licenseNumber: licenseNumber.trim() || null,
      address: address.trim() || null,
      status,
      notes: notes.trim() || null,
    };

    const url = isEdit ? `/api/drivers/${initial!.id}` : "/api/drivers";
    const method = isEdit ? "PATCH" : "POST";

    const res = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const json = await res.json();
    setSaving(false);
    if (!res.ok) {
      setError(json?.error?.message || `Failed to ${isEdit ? "update" : "create"} driver`);
      return;
    }
    onSaved();
  }

  return (
    <div className={styles.overlay} onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className={styles.modal}>
        <h2 className={styles.modalTitle}>
          {isEdit ? `Edit ${initial!.name}` : "New driver"}
        </h2>
        {error && <div className={styles.error}>{error}</div>}
        <form onSubmit={submit}>
          <div className={styles.field}>
            <label className={styles.label}>Full name *</label>
            <input
              className={styles.input}
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div className={styles.grid2}>
            <div className={styles.field}>
              <label className={styles.label}>Phone</label>
              <input
                className={styles.input}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="08012345678"
              />
            </div>
            <div className={styles.field}>
              <label className={styles.label}>License number</label>
              <input
                className={styles.input}
                value={licenseNumber}
                onChange={(e) => setLicenseNumber(e.target.value)}
              />
            </div>
          </div>
          <div className={styles.field}>
            <label className={styles.label}>Address</label>
            <input
              className={styles.input}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
            />
          </div>
          <div className={styles.field}>
            <label className={styles.label}>Status</label>
            <select
              className={styles.select2}
              value={status}
              onChange={(e) => setStatus(e.target.value)}
            >
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
          </div>
          <div className={styles.field}>
            <label className={styles.label}>Notes</label>
            <textarea
              className={styles.textarea}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>
          <div className={styles.formActions}>
            <button type="button" className={styles.secondaryBtn} onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className={styles.primaryBtn} disabled={saving}>
              {saving ? "Saving…" : isEdit ? "Save changes" : "Create driver"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
