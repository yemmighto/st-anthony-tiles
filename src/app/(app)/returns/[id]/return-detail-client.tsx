"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import styles from "../returns.module.css";
import { formatNaira } from "@/lib/utils";

type ReturnDetail = {
  id: string;
  returnNumber: string;
  status: string;
  reason: string;
  notes: string | null;
  totalCredit: number;
  appliedToSale: number;
  creditedToCustomer: number;
  createdAt: string;
  completedAt: string | null;
  location: { id: string; name: string; code: string };
  sale: {
    id: string;
    invoiceNumber: string;
    total: number;
    paidTotal: number;
    balanceDue: number;
  };
  customer: { id: string; name: string; phone: string | null } | null;
  createdBy: string;
  completedBy: string | null;
  creditNote: { amount: number; remaining: number; status: string } | null;
  lines: {
    id: string;
    productName: string;
    sku: string;
    baseUnit: string;
    quantity: number;
    unitPrice: number;
    lineCredit: number;
    condition: string;
    notes: string | null;
  }[];
};

function conditionLabel(c: string) {
  if (c === "sellable") return "Sellable (restocked)";
  if (c === "damaged") return "Damaged (written off)";
  return "Write off";
}

export default function ReturnDetailClient({
  ret,
  canComplete,
}: {
  ret: ReturnDetail;
  canComplete: boolean;
}) {
  const router = useRouter();
  const [completing, setCompleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function badgeClass(s: string) {
    if (s === "draft") return styles.badgeDraft;
    if (s === "completed") return styles.badgeCompleted;
    return styles.badgeCancelled;
  }

  async function complete() {
    if (!confirm("Complete this return? This will post stock movements and apply credit.")) return;
    setError(null);
    setCompleting(true);
    const res = await fetch(`/api/returns/${ret.id}/complete`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idempotencyKey: crypto.randomUUID() }),
    });
    const json = await res.json();
    setCompleting(false);
    if (!res.ok) {
      setError(json?.error?.message || "Failed to complete");
      return;
    }
    router.refresh();
  }

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div>
          <Link href="/returns" className={styles.secondaryBtn} style={{ padding: "4px 10px", fontSize: 12 }}>
            ← Back
          </Link>
          <h1 className={styles.title} style={{ marginTop: 12 }}>
            {ret.returnNumber}
            <span className={`${styles.badge} ${badgeClass(ret.status)}`} style={{ marginLeft: 12, verticalAlign: "middle" }}>
              {ret.status}
            </span>
          </h1>
          <p className={styles.subtitle}>
            Against invoice{" "}
            <Link href={`/sales/${ret.sale.id}/receipt`} className={styles.link}>
              {ret.sale.invoiceNumber}
            </Link>{" "}
            · {ret.location.name} ({ret.location.code})
          </p>
        </div>
        {canComplete && (
          <button className={styles.primaryBtn} onClick={complete} disabled={completing}>
            {completing ? "Completing…" : "Complete return"}
          </button>
        )}
      </div>

      {error && <div className={styles.error}>{error}</div>}

      {ret.status === "draft" && (
        <div className={styles.notice}>
          This return is a <strong>draft</strong>. Completing it will:
          <ul style={{ marginTop: 6, marginBottom: 0, paddingLeft: 20 }}>
            <li>Restock sellable items or write off damaged ones</li>
            <li>Apply {formatNaira(ret.totalCredit)} of credit to invoice {ret.sale.invoiceNumber}</li>
            <li>Store any remaining amount as a customer credit note</li>
          </ul>
        </div>
      )}

      <div className={styles.card}>
        <div className={styles.cardHeader}>
          <h2 className={styles.cardTitle}>Summary</h2>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(180px, 1fr))", gap: 16 }}>
          <div>
            <div className={styles.muted}>Total credit</div>
            <div style={{ fontSize: 22, fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>
              {formatNaira(ret.totalCredit)}
            </div>
          </div>
          <div>
            <div className={styles.muted}>Applied to invoice</div>
            <div style={{ fontSize: 22, fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>
              {formatNaira(ret.appliedToSale)}
            </div>
          </div>
          <div>
            <div className={styles.muted}>Customer credit note</div>
            <div style={{ fontSize: 22, fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>
              {formatNaira(ret.creditedToCustomer)}
            </div>
          </div>
        </div>
      </div>

      <div className={styles.card}>
        <div className={styles.cardHeader}>
          <h2 className={styles.cardTitle}>Details</h2>
        </div>
        <div style={{ fontSize: 13, display: "grid", gap: 8 }}>
          <div>
            <strong>Reason</strong> · {ret.reason}
          </div>
          {ret.notes && (
            <div>
              <strong>Notes</strong> · {ret.notes}
            </div>
          )}
          <div>
            <strong>Customer</strong> · {ret.customer ? `${ret.customer.name}${ret.customer.phone ? ` (${ret.customer.phone})` : ""}` : "Walk-in"}
          </div>
          <div>
            <strong>Created</strong> · {ret.createdBy} ·{" "}
            <span className={styles.muted}>
              {new Date(ret.createdAt).toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" })}
            </span>
          </div>
          {ret.completedAt && (
            <div>
              <strong>Completed</strong> · {ret.completedBy} ·{" "}
              <span className={styles.muted}>
                {new Date(ret.completedAt).toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" })}
              </span>
            </div>
          )}
        </div>
      </div>

      <div className={styles.card}>
        <div className={styles.cardHeader}>
          <h2 className={styles.cardTitle}>Lines</h2>
        </div>
        <table className={styles.table} style={{ border: "none", borderRadius: 0 }}>
          <thead>
            <tr>
              <th>Product</th>
              <th className={styles.num}>Qty</th>
              <th className={styles.num}>Unit</th>
              <th className={styles.num}>Credit</th>
              <th>Condition</th>
            </tr>
          </thead>
          <tbody>
            {ret.lines.map((l) => (
              <tr key={l.id}>
                <td>
                  <strong>{l.productName}</strong>
                  <div className={styles.muted}>
                    <span className={styles.code}>{l.sku}</span> · {l.baseUnit}
                  </div>
                </td>
                <td className={styles.num}>{l.quantity}</td>
                <td className={styles.num}>{formatNaira(l.unitPrice)}</td>
                <td className={styles.num}>{formatNaira(l.lineCredit)}</td>
                <td className={styles.muted}>{conditionLabel(l.condition)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {ret.creditNote && (
        <div className={styles.card}>
          <div className={styles.cardHeader}>
            <h2 className={styles.cardTitle}>Customer credit note</h2>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 16, fontSize: 13 }}>
            <div>
              <div className={styles.muted}>Original amount</div>
              <div style={{ fontWeight: 600 }}>{formatNaira(ret.creditNote.amount)}</div>
            </div>
            <div>
              <div className={styles.muted}>Remaining</div>
              <div style={{ fontWeight: 600 }}>{formatNaira(ret.creditNote.remaining)}</div>
            </div>
            <div>
              <div className={styles.muted}>Status</div>
              <div style={{ fontWeight: 600, textTransform: "capitalize" }}>{ret.creditNote.status}</div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
