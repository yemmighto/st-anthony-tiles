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
            <div className={`${styles.kpiValue} ${customer.currentDebt > 0.001 ? styles.debtRed : ""}`}>
              {formatNaira(customer.currentDebt)}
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
