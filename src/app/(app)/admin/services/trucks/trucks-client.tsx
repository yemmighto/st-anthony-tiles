"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import styles from "../services.module.css";

type Truck = {
  id: string;
  serialCode: string;
  plateNumber: string | null;
  make: string | null;
  model: string | null;
  year: number | null;
  capacityTons: number | null;
  status: string;
  notes: string | null;
  tripCount: number;
};

export default function TrucksClient({
  canManage,
  trucks,
}: {
  canManage: boolean;
  trucks: Truck[];
}) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Truck | null>(null);

  const filtered = useMemo(() => {
    return trucks.filter((t) => {
      if (statusFilter && t.status !== statusFilter) return false;
      if (!q) return true;
      const search = q.toLowerCase();
      return (
        t.serialCode.toLowerCase().includes(search) ||
        (t.plateNumber ?? "").toLowerCase().includes(search) ||
        (t.make ?? "").toLowerCase().includes(search) ||
        (t.model ?? "").toLowerCase().includes(search)
      );
    });
  }, [trucks, q, statusFilter]);

  function openCreate() {
    setEditing(null);
    setModalOpen(true);
  }
  function openEdit(t: Truck) {
    setEditing(t);
    setModalOpen(true);
  }

  async function handleDelete(t: Truck) {
    if (!confirm(`Delete truck "${t.serialCode}"?`)) return;
    const res = await fetch(`/api/trucks/${t.id}`, { method: "DELETE" });
    const json = await res.json();
    if (!res.ok) {
      alert(json?.error?.message || "Failed to delete");
      return;
    }
    router.refresh();
  }

  function statusBadgeClass(status: string) {
    if (status === "active") return `${styles.badge} ${styles.badgeActive}`;
    if (status === "maintenance") return `${styles.badge} ${styles.badgeMaintenance}`;
    return `${styles.badge} ${styles.badgeInactive}`;
  }

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div>
          <h1 className={styles.title}>Trucks</h1>
          <p className={styles.subtitle}>
            {trucks.length} truck{trucks.length === 1 ? "" : "s"} registered
          </p>
        </div>
        {canManage && (
          <button className={styles.primaryBtn} onClick={openCreate}>
            + New truck
          </button>
        )}
      </div>

      <div className={styles.filters}>
        <input
          className={styles.search}
          placeholder="Search by serial code, plate, make, model…"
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
          <option value="maintenance">Maintenance</option>
          <option value="inactive">Inactive</option>
        </select>
      </div>

      {filtered.length === 0 ? (
        <div className={styles.emptyState}>
          {trucks.length === 0
            ? "No trucks registered yet." + (canManage ? " Click + New truck to start." : "")
            : "No trucks match your filters."}
        </div>
      ) : (
        <table className={styles.table}>
          <thead>
            <tr>
              <th>Serial Code</th>
              <th>Plate</th>
              <th>Make / Model</th>
              <th className={styles.num}>Year</th>
              <th className={styles.num}>Capacity (t)</th>
              <th className={styles.num}>Trips</th>
              <th>Status</th>
              {canManage && <th style={{ width: 130 }}></th>}
            </tr>
          </thead>
          <tbody>
            {filtered.map((t) => (
              <tr key={t.id}>
                <td>
                  <Link href={`/admin/services/trucks/${t.id}`} className={styles.link}>
                    <span className={styles.code}>{t.serialCode}</span>
                  </Link>
                </td>
                <td>{t.plateNumber || "—"}</td>
                <td>
                  {[t.make, t.model].filter(Boolean).join(" ") || "—"}
                </td>
                <td className={styles.num}>{t.year ?? "—"}</td>
                <td className={styles.num}>{t.capacityTons ?? "—"}</td>
                <td className={styles.num}>{t.tripCount}</td>
                <td>
                  <span className={statusBadgeClass(t.status)}>{t.status}</span>
                </td>
                {canManage && (
                  <td className={styles.num}>
                    <div className={styles.rowActions}>
                      <button
                        className={styles.secondaryBtn}
                        style={{ padding: "4px 10px", fontSize: 12 }}
                        onClick={() => openEdit(t)}
                      >
                        Edit
                      </button>
                      <button
                        className={styles.iconBtn}
                        onClick={() => handleDelete(t)}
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
        <TruckModal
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

function TruckModal({
  initial,
  onClose,
  onSaved,
}: {
  initial: Truck | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const isEdit = !!initial;
  const [serialCode, setSerialCode] = useState(initial?.serialCode ?? "");
  const [plateNumber, setPlateNumber] = useState(initial?.plateNumber ?? "");
  const [make, setMake] = useState(initial?.make ?? "");
  const [model, setModel] = useState(initial?.model ?? "");
  const [year, setYear] = useState(initial?.year ? String(initial.year) : "");
  const [capacityTons, setCapacityTons] = useState(
    initial?.capacityTons ? String(initial.capacityTons) : ""
  );
  const [status, setStatus] = useState(initial?.status ?? "active");
  const [notes, setNotes] = useState(initial?.notes ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);

    const body = {
      serialCode: serialCode.trim(),
      plateNumber: plateNumber.trim() || null,
      make: make.trim() || null,
      model: model.trim() || null,
      year: year ? Number(year) : null,
      capacityTons: capacityTons ? Number(capacityTons) : null,
      status,
      notes: notes.trim() || null,
    };

    const url = isEdit ? `/api/trucks/${initial!.id}` : "/api/trucks";
    const method = isEdit ? "PATCH" : "POST";

    const res = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const json = await res.json();
    setSaving(false);
    if (!res.ok) {
      setError(json?.error?.message || `Failed to ${isEdit ? "update" : "create"} truck`);
      return;
    }
    onSaved();
  }

  return (
    <div className={styles.overlay} onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className={styles.modal}>
        <h2 className={styles.modalTitle}>
          {isEdit ? `Edit ${initial!.serialCode}` : "New truck"}
        </h2>
        {error && <div className={styles.error}>{error}</div>}
        <form onSubmit={submit}>
          <div className={styles.grid2}>
            <div className={styles.field}>
              <label className={styles.label}>Serial code *</label>
              <input
                className={styles.input}
                required
                value={serialCode}
                onChange={(e) => setSerialCode(e.target.value)}
                placeholder="TRK-001"
              />
            </div>
            <div className={styles.field}>
              <label className={styles.label}>Plate number</label>
              <input
                className={styles.input}
                value={plateNumber}
                onChange={(e) => setPlateNumber(e.target.value)}
                placeholder="LAG-123-XY"
              />
            </div>
            <div className={styles.field}>
              <label className={styles.label}>Make</label>
              <input
                className={styles.input}
                value={make}
                onChange={(e) => setMake(e.target.value)}
                placeholder="Mercedes"
              />
            </div>
            <div className={styles.field}>
              <label className={styles.label}>Model</label>
              <input
                className={styles.input}
                value={model}
                onChange={(e) => setModel(e.target.value)}
                placeholder="Actros"
              />
            </div>
            <div className={styles.field}>
              <label className={styles.label}>Year</label>
              <input
                className={styles.input}
                type="number"
                min="1950"
                max="2100"
                value={year}
                onChange={(e) => setYear(e.target.value)}
              />
            </div>
            <div className={styles.field}>
              <label className={styles.label}>Capacity (tons)</label>
              <input
                className={styles.input}
                type="number"
                step="0.01"
                min="0"
                value={capacityTons}
                onChange={(e) => setCapacityTons(e.target.value)}
              />
            </div>
          </div>
          <div className={styles.field}>
            <label className={styles.label}>Status</label>
            <select
              className={styles.select2}
              value={status}
              onChange={(e) => setStatus(e.target.value)}
            >
              <option value="active">Active</option>
              <option value="maintenance">Maintenance</option>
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
              {saving ? "Saving…" : isEdit ? "Save changes" : "Create truck"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
