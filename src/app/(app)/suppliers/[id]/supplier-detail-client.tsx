"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import styles from "../suppliers.module.css";
import { formatNaira } from "@/lib/utils";
import OpeningBalanceSection from "@/components/OpeningBalanceSection";

type Supplier = {
  id: string;
  name: string;
  contactPerson: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  paymentTerms: string | null;
  currentBalance: number;
  unallocatedCredit: number;
  outstandingDebt: number;
};

type StatementEntry = {
  date: string;
  type: "receipt" | "payment";
  ref: string;
  description: string;
  debit: number;
  credit: number;
  balance: number;
};

export default function SupplierDetailClient({
  supplier,
  statement,
  canPay,
  canManageOpeningBalance,
}: {
  supplier: Supplier;
  statement: StatementEntry[];
  canPay: boolean;
  canManageOpeningBalance: boolean;
}) {
  const router = useRouter();
  const [payOpen, setPayOpen] = useState(false);
  const [applyCreditOpen, setApplyCreditOpen] = useState(false);

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div>
          <Link href="/suppliers" className={styles.secondaryBtn} style={{ padding: "4px 10px", fontSize: 12 }}>← Back</Link>
          <h1 className={styles.title} style={{ marginTop: 12 }}>{supplier.name}</h1>
          <p className={styles.subtitle}>
            {[supplier.contactPerson, supplier.phone, supplier.email].filter(Boolean).join(" · ") || "No contact details"}
          </p>
        </div>
        {canPay && supplier.currentBalance > 0.001 && (
          <button className={styles.primaryBtn} onClick={() => setPayOpen(true)}>
            Record payment
          </button>
        )}
      </div>

      <div className={styles.detailHeader}>
        <div className={styles.kpis}>
          <div>
            <div className={styles.kpiLabel}>Balance owing</div>
            <div
              className={`${styles.kpiValue} ${
                supplier.currentBalance > 0.001
                  ? styles.debtRed
                  : supplier.currentBalance < -0.001
                  ? styles.creditGreen
                  : ""
              }`}
            >
              {formatNaira(Math.abs(supplier.currentBalance))}
            </div>
            <div
              style={{
                fontSize: 11,
                marginTop: 4,
                color:
                  supplier.currentBalance > 0.001
                    ? "var(--color-danger-fg)"
                    : supplier.currentBalance < -0.001
                    ? "var(--color-success-fg)"
                    : "var(--color-text-muted)",
              }}
            >
              {supplier.currentBalance > 0.001
                ? "We owe the supplier"
                : supplier.currentBalance < -0.001
                ? "Supplier credit (usable for future payables)"
                : "Settled"}
            </div>
          </div>

          {supplier.unallocatedCredit > 0.001 && supplier.outstandingDebt > 0.001 && (
            <div>
              <div className={styles.kpiLabel}>Unallocated credit</div>
              <div className={`${styles.kpiValue} ${styles.creditGreen}`}>
                {formatNaira(supplier.unallocatedCredit)}
              </div>
              {canPay && (
                <button
                  className={styles.applyCreditBtn}
                  onClick={() => setApplyCreditOpen(true)}
                >
                  Apply to outstanding debt
                </button>
              )}
            </div>
          )}
          <div>
            <div className={styles.kpiLabel}>Payment terms</div>
            <div className={styles.kpiValue} style={{ fontSize: 15 }}>{supplier.paymentTerms || "—"}</div>
          </div>
          <div>
            <div className={styles.kpiLabel}>Statements</div>
            <div className={styles.kpiValue}>{statement.length}</div>
          </div>
        </div>
      </div>

      <div className={styles.section}>
        <div className={styles.sectionHeader}>
          <h2 className={styles.sectionTitle}>Statement</h2>
          <span className={styles.sectionCount}>{statement.length} entries</span>
        </div>
        {statement.length === 0 ? (
          <div style={{ padding: 24, textAlign: "center", color: "var(--color-text-muted)", fontSize: 13 }}>
            No transactions yet.
          </div>
        ) : (
          <table className={styles.table} style={{ border: "none", borderRadius: 0 }}>
            <thead>
              <tr>
                <th>Date</th>
                <th>Reference</th>
                <th>Description</th>
                <th className={styles.num}>Paid</th>
                <th className={styles.num}>Received</th>
                <th className={styles.num}>Balance</th>
              </tr>
            </thead>
            <tbody>
              {statement.map((e, i) => (
                <tr key={i}>
                  <td className={styles.muted}>
                    {new Date(e.date).toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" })}
                  </td>
                  <td>{e.ref}</td>
                  <td className={styles.muted}>{e.description}</td>
                  <td className={styles.num}>{e.debit > 0 ? formatNaira(e.debit) : "—"}</td>
                  <td className={styles.num}>{e.credit > 0 ? formatNaira(e.credit) : "—"}</td>
                  <td className={`${styles.num} ${e.balance > 0.001 ? styles.debtRed : ""}`}>
                    {formatNaira(e.balance)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <OpeningBalanceSection
        kind="supplier"
        entityId={supplier.id}
        canManage={canManageOpeningBalance}
      />

      {applyCreditOpen && (
        <ApplySupplierCreditModal
          supplier={supplier}
          onClose={() => setApplyCreditOpen(false)}
          onSaved={() => {
            setApplyCreditOpen(false);
            router.refresh();
          }}
        />
      )}

      {payOpen && (
        <RecordPaymentModal
          supplier={supplier}
          onClose={() => setPayOpen(false)}
          onSaved={() => { setPayOpen(false); router.refresh(); }}
        />
      )}
    </div>
  );
}

function RecordPaymentModal({
  supplier,
  onClose,
  onSaved,
}: {
  supplier: Supplier;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [amount, setAmount] = useState(String(supplier.currentBalance.toFixed(2)));
  const [method, setMethod] = useState<"cash" | "transfer" | "pos" | "cheque">("transfer");
  const [reference, setReference] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const amt = Number(amount);
    if (!Number.isFinite(amt) || amt <= 0) { setError("Amount must be > 0"); return; }
    setSaving(true);
    const res = await fetch("/api/supplier-payments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        idempotencyKey: crypto.randomUUID(),
        supplierId: supplier.id,
        amount: amt,
        method,
        reference: reference || undefined,
        notes: notes || undefined,
      }),
    });
    const json = await res.json();
    setSaving(false);
    if (!res.ok) { setError(json?.error?.message || "Failed"); return; }
    onSaved();
  }

  return (
    <div className={styles.overlay} onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className={styles.modal}>
        <h2 className={styles.modalTitle}>Record payment — {supplier.name}</h2>
        {error && <div className={styles.error}>{error}</div>}
        <form onSubmit={submit}>
          <div className={styles.field}>
            <label className={styles.label}>Amount (₦)</label>
            <input className={styles.input} type="number" step="0.01" min="0.01"
              value={amount} onChange={(e) => setAmount(e.target.value)} />
            <div className={styles.muted} style={{ marginTop: 4 }}>
              Current balance: {formatNaira(Math.abs(supplier.currentBalance))}
            </div>
          </div>
          <div className={styles.field}>
            <label className={styles.label}>Method</label>
            <select className={styles.select} value={method} onChange={(e) => setMethod(e.target.value as typeof method)}>
              <option value="cash">Cash</option>
              <option value="transfer">Bank transfer</option>
              <option value="pos">POS terminal</option>
              <option value="cheque">Cheque</option>
            </select>
          </div>
          <div className={styles.field}>
            <label className={styles.label}>Reference</label>
            <input className={styles.input} value={reference} onChange={(e) => setReference(e.target.value)} />
          </div>
          <div className={styles.field}>
            <label className={styles.label}>Notes</label>
            <textarea className={styles.textarea} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>
          <div className={styles.notice}>Payment will be allocated to the oldest unpaid receipts first.</div>
          <div className={styles.actions}>
            <button type="button" className={styles.secondaryBtn} onClick={onClose}>Cancel</button>
            <button type="submit" className={styles.primaryBtn} disabled={saving}>
              {saving ? "Recording…" : "Record payment"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────
// Apply supplier credit modal
// ─────────────────────────────────────────────────
function ApplySupplierCreditModal({
  supplier,
  onClose,
  onSaved,
}: {
  supplier: Supplier;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<null | {
    totalApplied: number;
    remainingCredit: number;
    appliedTo: { kind: string; label: string; amount: number }[];
  }>(null);

  const preview = Math.min(supplier.unallocatedCredit, supplier.outstandingDebt);

  async function submit() {
    setError(null);
    setSaving(true);
    const res = await fetch(`/api/suppliers/${supplier.id}/apply-credit`, {
      method: "POST",
    });
    const json = await res.json();
    setSaving(false);
    if (!res.ok) {
      setError(json?.error?.message || "Failed to apply credit");
      return;
    }
    setResult(json.data);
  }

  if (result) {
    return (
      <div className={styles.overlay} onClick={(e) => e.target === e.currentTarget && onSaved()}>
        <div className={styles.modal}>
          <h2 className={styles.modalTitle}>Credit applied</h2>
          <p className={styles.muted} style={{ marginBottom: 16 }}>
            Applied {formatNaira(result.totalApplied)} of credit against outstanding payables.
          </p>
          <table className={styles.table} style={{ fontSize: 13 }}>
            <thead>
              <tr>
                <th>Applied to</th>
                <th style={{ textAlign: "right" }}>Amount</th>
              </tr>
            </thead>
            <tbody>
              {result.appliedTo.map((a, i) => (
                <tr key={i}>
                  <td>
                    <span style={{ textTransform: "capitalize", marginRight: 8, fontSize: 11, color: "var(--color-text-muted)" }}>
                      [{a.kind.replace("_", " ")}]
                    </span>
                    {a.label}
                  </td>
                  <td style={{ textAlign: "right" }}>{formatNaira(a.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {result.remainingCredit > 0.001 && (
            <p className={styles.muted} style={{ marginTop: 12 }}>
              Remaining credit: <strong>{formatNaira(result.remainingCredit)}</strong>
            </p>
          )}
          <div className={styles.actions} style={{ marginTop: 20 }}>
            <button className={styles.primaryBtn} onClick={onSaved}>
              Done
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.overlay} onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className={styles.modal}>
        <h2 className={styles.modalTitle}>Apply credit to payables</h2>
        <p className={styles.muted} style={{ marginBottom: 16 }}>
          This will apply <strong>{formatNaira(preview)}</strong> of the supplier&apos;s
          unallocated credit against outstanding payables — starting with opening
          balances, then unpaid receipts, then unpaid orders.
        </p>
        <div className={styles.notice}>
          <div style={{ display: "flex", justifyContent: "space-between", padding: "4px 0" }}>
            <span>Unallocated credit available</span>
            <strong>{formatNaira(supplier.unallocatedCredit)}</strong>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", padding: "4px 0" }}>
            <span>Outstanding payables</span>
            <strong>{formatNaira(supplier.outstandingDebt)}</strong>
          </div>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              padding: "8px 0 0 0",
              marginTop: 8,
              borderTop: "1px solid var(--color-border)",
            }}
          >
            <span>Will apply</span>
            <strong>{formatNaira(preview)}</strong>
          </div>
        </div>
        {error && <div className={styles.error} style={{ marginTop: 12 }}>{error}</div>}
        <div className={styles.actions} style={{ marginTop: 20 }}>
          <button className={styles.secondaryBtn} onClick={onClose} disabled={saving}>
            Cancel
          </button>
          <button className={styles.primaryBtn} onClick={submit} disabled={saving}>
            {saving ? "Applying…" : "Apply credit"}
          </button>
        </div>
      </div>
    </div>
  );
}
