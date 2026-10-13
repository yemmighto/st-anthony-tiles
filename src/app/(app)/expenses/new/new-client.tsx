"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import styles from "../expenses.module.css";

type Option = { id: string; name: string; code?: string };

export default function NewExpenseClient({
  categories,
  locations,
}: {
  categories: Option[];
  locations: Option[];
}) {
  const router = useRouter();
  const [categoryId, setCategoryId] = useState(categories[0]?.id ?? "");
  const [locationId, setLocationId] = useState(locations[0]?.id ?? "");
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [expenseDate, setExpenseDate] = useState(new Date().toISOString().slice(0, 10));
  const [paymentMethod, setPaymentMethod] = useState<"cash" | "transfer" | "pos" | "cheque">("cash");
  const [paymentReference, setPaymentReference] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!categoryId) { setError("Choose a category"); return; }
    const amt = Number(amount);
    if (!Number.isFinite(amt) || amt <= 0) { setError("Amount must be greater than zero"); return; }
    if (!description.trim()) { setError("Description is required"); return; }

    setSaving(true);
    const res = await fetch("/api/expenses", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        categoryId,
        locationId: locationId || null,
        amount: amt,
        description: description.trim(),
        expenseDate: new Date(expenseDate).toISOString(),
        paymentMethod,
        paymentReference: paymentReference || undefined,
      }),
    });
    const json = await res.json();
    setSaving(false);
    if (!res.ok) { setError(json?.error?.message || "Failed"); return; }
    router.push("/expenses");
    router.refresh();
  }

  return (
    <div className={styles.page} style={{ maxWidth: 720 }}>
      <div className={styles.header}>
        <div>
          <Link href="/expenses" className={styles.secondaryBtn} style={{ padding: "4px 10px", fontSize: 12 }}>← Back</Link>
          <h1 className={styles.title} style={{ marginTop: 12 }}>Record expense</h1>
          <p className={styles.subtitle}>Submitted expenses need approval before they count in reports.</p>
        </div>
      </div>

      {error && <div className={styles.error}>{error}</div>}

      <form onSubmit={submit} className={styles.card}>
        <div className={styles.grid2}>
          <div className={styles.field}>
            <label className={styles.label}>Category *</label>
            <select className={styles.select} value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
              <option value="">— Select —</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          <div className={styles.field}>
            <label className={styles.label}>Branch</label>
            <select className={styles.select} value={locationId} onChange={(e) => setLocationId(e.target.value)}>
              <option value="">Business-wide (no branch)</option>
              {locations.map((l) => <option key={l.id} value={l.id}>{l.name} ({l.code})</option>)}
            </select>
          </div>
        </div>

        <div className={styles.grid2}>
          <div className={styles.field}>
            <label className={styles.label}>Amount (₦) *</label>
            <input className={styles.input} type="number" step="0.01" min="0"
              value={amount} onChange={(e) => setAmount(e.target.value)} />
          </div>
          <div className={styles.field}>
            <label className={styles.label}>Date *</label>
            <input className={styles.input} type="date" value={expenseDate}
              onChange={(e) => setExpenseDate(e.target.value)} />
          </div>
        </div>

        <div className={styles.field}>
          <label className={styles.label}>Description *</label>
          <textarea className={styles.textarea} value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="e.g. October electricity bill for Shop A" />
        </div>

        <div className={styles.grid2}>
          <div className={styles.field}>
            <label className={styles.label}>Payment method</label>
            <select className={styles.select} value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value as typeof paymentMethod)}>
              <option value="cash">Cash</option>
              <option value="transfer">Bank transfer</option>
              <option value="pos">POS terminal</option>
              <option value="cheque">Cheque</option>
            </select>
          </div>
          <div className={styles.field}>
            <label className={styles.label}>Payment reference (optional)</label>
            <input className={styles.input} value={paymentReference}
              onChange={(e) => setPaymentReference(e.target.value)}
              placeholder="Cheque number, bank ref…" />
          </div>
        </div>

        <div className={styles.actions}>
          <Link href="/expenses" className={styles.secondaryBtn}>Cancel</Link>
          <button type="submit" className={styles.primaryBtn} disabled={saving}>
            {saving ? "Saving…" : "Submit for approval"}
          </button>
        </div>
      </form>
    </div>
  );
}
