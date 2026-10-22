"use client";

import { useState } from "react";
import styles from "./trips/trips.module.css";

type TripOption = {
  id: string;
  tripNumber: string;
  tripDate: string;
  origin: string;
  destination: string;
};

export type ExpenseInitial = {
  id?: string;
  type: string;
  description: string;
  amount: number;
  expenseDate: string;
  notes: string | null;
};

export default function ExpenseModal({
  truckId,
  fixedTripId,
  trips,
  initial,
  onClose,
  onSaved,
}: {
  truckId: string;
  fixedTripId?: string;
  trips?: TripOption[];
  initial?: ExpenseInitial;
  onClose: () => void;
  onSaved: () => void;
}) {
  const isEdit = !!initial?.id;

  const [type, setType] = useState(initial?.type ?? "tyre");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [amount, setAmount] = useState(initial ? String(initial.amount) : "");
  const [expenseDate, setExpenseDate] = useState(
    initial?.expenseDate
      ? new Date(initial.expenseDate).toISOString().slice(0, 10)
      : new Date().toISOString().slice(0, 10)
  );
  const [tripId, setTripId] = useState(fixedTripId ?? "");
  const [notes, setNotes] = useState(initial?.notes ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);

    const body = {
      truckId,
      tripId: tripId || null,
      type,
      description: description.trim(),
      amount: Number(amount),
      expenseDate,
      notes: notes.trim() || null,
    };

    const url = isEdit
      ? `/api/trip-expenses/${initial!.id}`
      : "/api/trip-expenses";
    const method = isEdit ? "PATCH" : "POST";

    try {
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = await res.json();
      setSaving(false);
      if (!res.ok) {
        setError(json?.error?.message || "Failed to save expense");
        return;
      }
      onSaved();
    } catch {
      setSaving(false);
      setError("Network error. Try again.");
    }
  }

  return (
    <div
      className={styles.overlay}
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className={styles.modal}>
        <h2 className={styles.modalTitle}>
          {isEdit ? "Edit expense" : "Record expense"}
        </h2>
        {error && <div className={styles.error}>{error}</div>}
        <form onSubmit={submit}>
          <div className={styles.grid2}>
            <div className={styles.field}>
              <label className={styles.label}>Type *</label>
              <select
                className={styles.select2}
                value={type}
                onChange={(e) => setType(e.target.value)}
              >
                <option value="tyre">Tyre</option>
                <option value="service">Service</option>
                <option value="repair">Repair</option>
                <option value="other">Other</option>
              </select>
            </div>
            <div className={styles.field}>
              <label className={styles.label}>Amount (₦) *</label>
              <input
                className={styles.input}
                type="number"
                step="0.01"
                min="0.01"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </div>
          </div>

          <div className={styles.field}>
            <label className={styles.label}>Description *</label>
            <input
              className={styles.input}
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="e.g. Front tyres replaced"
            />
          </div>

          <div className={styles.grid2}>
            <div className={styles.field}>
              <label className={styles.label}>Date *</label>
              <input
                className={styles.input}
                type="date"
                required
                value={expenseDate}
                onChange={(e) => setExpenseDate(e.target.value)}
              />
            </div>

            {!fixedTripId && trips && trips.length > 0 && (
              <div className={styles.field}>
                <label className={styles.label}>Link to trip (optional)</label>
                <select
                  className={styles.select2}
                  value={tripId}
                  onChange={(e) => setTripId(e.target.value)}
                >
                  <option value="">— Not linked —</option>
                  {trips.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.tripNumber} · {t.origin} → {t.destination}
                    </option>
                  ))}
                </select>
              </div>
            )}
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
            <button
              type="button"
              className={styles.secondaryBtn}
              onClick={onClose}
            >
              Cancel
            </button>
            <button
              type="submit"
              className={styles.primaryBtn}
              disabled={saving}
            >
              {saving ? "Saving…" : isEdit ? "Save changes" : "Record expense"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
