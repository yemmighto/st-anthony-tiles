"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import styles from "../customers.module.css";
import { formatNaira } from "@/lib/utils";
import OpeningBalanceSection from "@/components/OpeningBalanceSection";

type Customer = {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  address: string | null;
  creditLimit: number | null;
  currentDebt: number;
  unallocatedCredit: number;
};

type StatementEntry = {
  date: string;
  type: "sale" | "payment";
  ref: string;
  description: string;
  debit: number;
  credit: number;
  balance: number;
};

export default function CustomerDetailClient({
  customer,
  sales,
  statement,
  canReceivePayment,
  canManageOpeningBalance,
}: {
  customer: Customer;
  sales: { id: string; invoiceNumber: string; date: string; total: number; paidTotal: number; balanceDue: number }[];
  statement: StatementEntry[];
  canReceivePayment: boolean;
  canManageOpeningBalance: boolean;
}) {
  const router = useRouter();
  const [payOpen, setPayOpen] = useState(false);
  const [applyCreditOpen, setApplyCreditOpen] = useState(false);

  const remaining =
    customer.creditLimit != null ? Math.max(0, customer.creditLimit - customer.currentDebt) : null;

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div>
          <Link href="/customers" className={styles.secondaryBtn} style={{ padding: "4px 10px", fontSize: 12 }}>← Back</Link>
          <h1 className={styles.title} style={{ marginTop: 12 }}>{customer.name}</h1>
          <p className={styles.subtitle}>
            {[customer.phone, customer.email, customer.address].filter(Boolean).join(" · ") || "No contact details"}
          </p>
        </div>
        {canReceivePayment && (
          <button className={styles.primaryBtn} onClick={() => setPayOpen(true)}>
            Record payment
          </button>
        )}
      </div>

      <div className={styles.detailHeader}>
        <div className={styles.kpis}>
          <div className={styles.kpi}>
            <div className={styles.kpiLabel}>Current debt</div>
            <div
              className={`${styles.kpiValue} ${
                customer.currentDebt > 0.001
                  ? styles.debtRed
                  : customer.currentDebt < -0.001
                  ? styles.creditGreen
                  : ""
              }`}
            >
              {formatNaira(Math.abs(customer.currentDebt))}
            </div>
            <div
              style={{
                fontSize: 11,
                marginTop: 4,
                color:
                  customer.currentDebt > 0.001
                    ? "var(--color-danger-fg)"
                    : customer.currentDebt < -0.001
                    ? "var(--color-success-fg)"
                    : "var(--color-text-muted)",
              }}
            >
              {customer.currentDebt > 0.001
                ? "Customer owes us"
                : customer.currentDebt < -0.001
                ? "We owe the customer"
                : "Settled"}
            </div>
          </div>
          <div className={styles.kpi}>
            <div className={styles.kpiLabel}>Credit limit</div>
            <div className={styles.kpiValue}>
              {customer.creditLimit != null ? formatNaira(customer.creditLimit) : "—"}
            </div>
          </div>
          {remaining != null && (
            <div className={styles.kpi}>
              <div className={styles.kpiLabel}>Available credit</div>
              <div className={styles.kpiValue}>{formatNaira(remaining)}</div>
            </div>
          )}
          {customer.unallocatedCredit > 0.001 && (
            <div className={styles.kpi}>
              <div className={styles.kpiLabel}>Unallocated credit</div>
              <div className={`${styles.kpiValue} ${styles.creditGreen}`}>
                {formatNaira(customer.unallocatedCredit)}
              </div>
              {canReceivePayment && customer.currentDebt > 0.001 && (
                <button
                  className={styles.applyCreditBtn}
                  onClick={() => setApplyCreditOpen(true)}
                >
                  Apply to outstanding debt
                </button>
              )}
            </div>
          )}
          <div className={styles.kpi}>
            <div className={styles.kpiLabel}>Sales</div>
            <div className={styles.kpiValue}>{sales.length}</div>
          </div>
        </div>
      </div>

      <div className={styles.section}>
        <div className={styles.sectionHeader}>
          <h2 className={styles.sectionTitle}>Statement</h2>
          <span className={styles.sectionCount}>
            {statement.length} entr{statement.length === 1 ? "y" : "ies"}
          </span>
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
                <th className={styles.num}>Debit</th>
                <th className={styles.num}>Credit</th>
                <th className={styles.num}>Balance</th>
              </tr>
            </thead>
            <tbody>
              {statement.map((e, i) => (
                <tr key={i}>
                  <td className={styles.muted}>
                    {new Date(e.date).toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" })}
                  </td>
                  <td>
                    {e.type === "sale" ? (
                      <Link href={`/sales/${sales.find((s) => s.invoiceNumber === e.ref)?.id}/receipt`} className={styles.link}>
                        {e.ref}
                      </Link>
                    ) : (
                      e.ref
                    )}
                  </td>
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
        kind="customer"
        entityId={customer.id}
        canManage={canManageOpeningBalance}
      />

      {applyCreditOpen && (
        <ApplyCreditModal
          customer={customer}
          onClose={() => setApplyCreditOpen(false)}
          onSaved={() => {
            setApplyCreditOpen(false);
            router.refresh();
          }}
        />
      )}

      {payOpen && (
        <RecordPaymentModal
          customer={customer}
          onClose={() => setPayOpen(false)}
          onSaved={() => { setPayOpen(false); router.refresh(); }}
        />
      )}
    </div>
  );
}

function RecordPaymentModal({
  customer,
  onClose,
  onSaved,
}: {
  customer: Customer;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [amount, setAmount] = useState(String(customer.currentDebt.toFixed(2)));
  const [method, setMethod] = useState<"cash" | "transfer" | "pos">("cash");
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
    const res = await fetch("/api/customer-payments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        idempotencyKey: crypto.randomUUID(),
        customerId: customer.id,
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
        <h2 className={styles.modalTitle}>Record payment — {customer.name}</h2>
        {error && <div className={styles.error}>{error}</div>}

        <form onSubmit={submit}>
          <div className={styles.field}>
            <label className={styles.label}>Amount (₦)</label>
            <input className={styles.input} type="number" step="0.01" min="0.01"
              value={amount} onChange={(e) => setAmount(e.target.value)} />
            <div className={styles.muted} style={{ marginTop: 4 }}>
              Current debt: {formatNaira(customer.currentDebt)}
            </div>
          </div>

          <div className={styles.field}>
            <label className={styles.label}>Method</label>
            <select className={styles.select} value={method} onChange={(e) => setMethod(e.target.value as "cash" | "transfer" | "pos")}>
              <option value="cash">Cash</option>
              <option value="transfer">Bank transfer</option>
              <option value="pos">POS terminal</option>
            </select>
          </div>

          <div className={styles.field}>
            <label className={styles.label}>Reference (optional)</label>
            <input className={styles.input} value={reference} onChange={(e) => setReference(e.target.value)} />
          </div>

          <div className={styles.field}>
            <label className={styles.label}>Notes (optional)</label>
            <textarea className={styles.textarea} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>

          <div className={styles.notice}>
            Payment will be allocated to the oldest unpaid invoices first.
          </div>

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
// Apply credit modal
// ─────────────────────────────────────────────────
function ApplyCreditModal({
  customer,
  onClose,
  onSaved,
}: {
  customer: Customer;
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

  const preview = Math.min(customer.unallocatedCredit, customer.currentDebt);

  async function submit() {
    setError(null);
    setSaving(true);
    const res = await fetch(`/api/customers/${customer.id}/apply-credit`, {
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
            Applied {formatNaira(result.totalApplied)} of credit against outstanding debts.
          </p>
          <table className={styles.table} style={{ fontSize: 13 }}>
            <thead>
              <tr>
                <th>Applied to</th>
                <th className={styles.num}>Amount</th>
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
                  <td className={styles.num}>{formatNaira(a.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {result.remainingCredit > 0.001 && (
            <p className={styles.muted} style={{ marginTop: 12 }}>
              Remaining credit: <strong>{formatNaira(result.remainingCredit)}</strong>
            </p>
          )}
          <div className={styles.actions} style={{ display: "flex", justifyContent: "flex-end", marginTop: 20 }}>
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
        <h2 className={styles.modalTitle}>Apply credit to debts</h2>
        <p className={styles.muted} style={{ marginBottom: 16 }}>
          This will apply <strong>{formatNaira(preview)}</strong> of the customer&apos;s
          unallocated credit against their outstanding debts — starting with opening
          balances, then unpaid invoices, then unpaid orders.
        </p>
        <div className={styles.notice}>
          <div style={{ display: "flex", justifyContent: "space-between", padding: "4px 0" }}>
            <span>Unallocated credit available</span>
            <strong>{formatNaira(customer.unallocatedCredit)}</strong>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", padding: "4px 0" }}>
            <span>Current outstanding debt</span>
            <strong>{formatNaira(customer.currentDebt)}</strong>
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
        <div className={styles.actions} style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 20 }}>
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
