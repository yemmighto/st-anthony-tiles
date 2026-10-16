"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import styles from "./OpeningBalanceSection.module.css";
import { formatNaira } from "@/lib/utils";

type Kind = "customer" | "supplier";

type Row = {
  id: string;
  amount: number;
  allocated: number;
  remaining: number;
  asOfDate: string | null;
  notes: string | null;
  createdBy: string;
  createdAt: string;
};

export default function OpeningBalanceSection({
  kind,
  entityId,
  canManage,
}: {
  kind: Kind;
  entityId: string;
  canManage: boolean;
}) {
  const router = useRouter();
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [addOpen, setAddOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Row | null>(null);

  async function load() {
    setLoading(true);
    const url =
      kind === "customer"
        ? `/api/customers/${entityId}/opening-balances`
        : `/api/suppliers/${entityId}/opening-balances`;
    const res = await fetch(url);
    const json = await res.json();
    setRows(json.data || []);
    setLoading(false);
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entityId]);

  const total = rows.reduce((s, r) => s + r.amount, 0);

  return (
    <div className={styles.section}>
      <div className={styles.header}>
        <div>
          <h2 className={styles.title}>Opening balances</h2>
          <p className={styles.subtitle}>
            {loading
              ? "Loading…"
              : rows.length === 0
              ? "No opening balances recorded"
              : `${rows.length} entr${rows.length === 1 ? "y" : "ies"} · total ${formatNaira(total)}`}
          </p>
        </div>
        {canManage && (
          <button className={styles.primaryBtn} onClick={() => setAddOpen(true)}>
            + Record opening balance
          </button>
        )}
      </div>

      {rows.length > 0 && (
        <table className={styles.table}>
          <thead>
            <tr>
              <th>Date</th>
              <th>Notes</th>
              <th className={styles.num}>Amount</th>
              <th className={styles.num}>Remaining</th>
              <th>Created by</th>
              {canManage && <th style={{ width: 60 }}></th>}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td className={styles.muted}>
                  {r.asOfDate
                    ? new Date(r.asOfDate).toLocaleDateString("en-NG", { dateStyle: "medium" })
                    : new Date(r.createdAt).toLocaleDateString("en-NG", { dateStyle: "medium" })}
                </td>
                <td>{r.notes || <span className={styles.muted}>—</span>}</td>
                <td className={`${styles.num} ${r.amount < 0 ? styles.credit : ""}`}>
                  {formatNaira(r.amount)}
                </td>
                <td className={styles.num}>{formatNaira(r.remaining)}</td>
                <td className={styles.muted}>{r.createdBy}</td>
                {canManage && (
                  <td className={styles.num}>
                    <button
                      className={styles.deleteBtn}
                      onClick={() => setDeleteTarget(r)}
                      title="Delete"
                    >
                      ×
                    </button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {addOpen && (
        <AddModal
          kind={kind}
          entityId={entityId}
          onClose={() => setAddOpen(false)}
          onSaved={() => {
            setAddOpen(false);
            load();
            router.refresh();
          }}
        />
      )}

      {deleteTarget && (
        <DeleteModal
          kind={kind}
          row={deleteTarget}
          onClose={() => setDeleteTarget(null)}
          onSaved={() => {
            setDeleteTarget(null);
            load();
            router.refresh();
          }}
        />
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────
// Add modal
// ─────────────────────────────────────────────────
function AddModal({
  kind,
  entityId,
  onClose,
  onSaved,
}: {
  kind: Kind;
  entityId: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [amount, setAmount] = useState("");
  const [asOfDate, setAsOfDate] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const amt = Number(amount);
    if (!Number.isFinite(amt) || amt === 0) {
      setError("Amount must be a non-zero number");
      return;
    }
    setSaving(true);

    const url =
      kind === "customer"
        ? `/api/customers/${entityId}/opening-balances`
        : `/api/suppliers/${entityId}/opening-balances`;

    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        amount: amt,
        asOfDate: asOfDate || null,
        notes: notes || null,
      }),
    });
    const json = await res.json();
    setSaving(false);
    if (!res.ok) {
      setError(json?.error?.message || "Failed to save");
      return;
    }
    onSaved();
  }

  return (
    <div className={styles.overlay} onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className={styles.modal}>
        <h2 className={styles.modalTitle}>Record opening balance</h2>
        {error && <div className={styles.error}>{error}</div>}
        <form onSubmit={submit}>
          <div className={styles.field}>
            <label className={styles.label}>Amount (₦)</label>
            <input
              className={styles.input}
              type="number"
              step="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder={kind === "customer" ? "e.g. 250000" : "e.g. 180000"}
              required
            />
            <div className={styles.hint}>
              {kind === "customer"
                ? "Enter the amount this customer owes you from before you started using the system. If they've overpaid you, use Record Payment instead."
                : "Enter the amount you owe this supplier from before you started using the system. If you've overpaid them, use Pay Supplier instead."}
            </div>
          </div>

          <div className={styles.field}>
            <label className={styles.label}>As of date (optional)</label>
            <input
              className={styles.input}
              type="date"
              value={asOfDate}
              onChange={(e) => setAsOfDate(e.target.value)}
            />
          </div>

          <div className={styles.field}>
            <label className={styles.label}>Notes (optional)</label>
            <textarea
              className={styles.textarea}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Balance from paper ledger, June 2024"
            />
          </div>

          <div className={styles.actions}>
            <button type="button" className={styles.secondaryBtn} onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className={styles.primaryBtn} disabled={saving}>
              {saving ? "Saving…" : "Save"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────
// Delete modal
// ─────────────────────────────────────────────────
function DeleteModal({
  kind,
  row,
  onClose,
  onSaved,
}: {
  kind: Kind;
  row: Row;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (reason.trim().length < 3) {
      setError("Reason is required (min 3 characters)");
      return;
    }
    setSaving(true);

    const url =
      kind === "customer"
        ? `/api/customers/opening-balances/${row.id}`
        : `/api/suppliers/opening-balances/${row.id}`;

    const res = await fetch(url, {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reason: reason.trim() }),
    });
    const json = await res.json();
    setSaving(false);
    if (!res.ok) {
      setError(json?.error?.message || "Failed to delete");
      return;
    }
    onSaved();
  }

  return (
    <div className={styles.overlay} onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className={styles.modal}>
        <h2 className={styles.modalTitle}>Delete opening balance</h2>
        <p className={styles.subtitle} style={{ marginBottom: 16 }}>
          Amount: <strong>{formatNaira(row.amount)}</strong>
          {row.allocated > 0 && (
            <>
              <br />
              <span style={{ color: "var(--color-danger-fg)" }}>
                ⚠ Already has {formatNaira(row.allocated)} in payments allocated. Delete will fail.
              </span>
            </>
          )}
        </p>
        {error && <div className={styles.error}>{error}</div>}
        <form onSubmit={submit}>
          <div className={styles.field}>
            <label className={styles.label}>Reason (required)</label>
            <textarea
              className={styles.textarea}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Duplicate entry"
              required
            />
          </div>
          <div className={styles.actions}>
            <button type="button" className={styles.secondaryBtn} onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className={styles.dangerBtn} disabled={saving}>
              {saving ? "Deleting…" : "Delete"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
