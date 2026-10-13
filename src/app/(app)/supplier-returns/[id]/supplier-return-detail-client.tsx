"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import styles from "../supplier-returns.module.css";
import { formatNaira } from "@/lib/utils";

type ReturnDetail = {
  id: string;
  reference: string;
  status: string;
  reason: string;
  notes: string | null;
  totalCredit: number;
  appliedToReceipt: number;
  creditNoteAmount: number;
  createdAt: string;
  completedAt: string | null;
  supplier: { id: string; name: string; phone: string | null; email: string | null };
  goodsReceipt: {
    id: string;
    receiptNumber: string;
    totalAmount: number;
    paidTotal: number;
    balanceDue: number;
  };
  location: { id: string; name: string; code: string };
  createdBy: string;
  completedBy: string | null;
  creditNote: { amount: number; remaining: number; status: string } | null;
  lines: {
    id: string;
    productName: string;
    sku: string;
    baseUnit: string;
    quantity: number;
    unitCost: number;
    lineCredit: number;
    notes: string | null;
  }[];
};

export default function SupplierReturnDetailClient({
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
    if (
      !confirm(
        "Complete this supplier return? This will deduct stock from the branch and reduce the supplier payable."
      )
    )
      return;
    setError(null);
    setCompleting(true);
    const res = await fetch(`/api/supplier-returns/${ret.id}/complete`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idempotencyKey: crypto.randomUUID() }),
    });
    const json = await res.json();
    setCompleting(false);
    if (!res.ok) {
      setError(json?.error?.message || "Failed to complete supplier return");
      return;
    }
    router.refresh();
  }

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div>
          <Link
            href="/supplier-returns"
            className={styles.secondaryBtn}
            style={{ padding: "4px 10px", fontSize: 12 }}
          >
            ← Back
          </Link>
          <h1 className={styles.title} style={{ marginTop: 12 }}>
            {ret.reference}
            <span
              className={`${styles.badge} ${badgeClass(ret.status)}`}
              style={{ marginLeft: 12, verticalAlign: "middle" }}
            >
              {ret.status}
            </span>
          </h1>
          <p className={styles.subtitle}>
            {ret.supplier.name} ·{" "}
            <Link
              href={`/purchases/${ret.goodsReceipt.id}/receipts/${ret.goodsReceipt.id}`}
              className={styles.link}
            >
              {ret.goodsReceipt.receiptNumber}
            </Link>{" "}
            · {ret.location.name} ({ret.location.code})
          </p>
        </div>
        {canComplete && (
          <button
            className={styles.primaryBtn}
            onClick={complete}
            disabled={completing}
          >
            {completing ? "Completing…" : "Complete return"}
          </button>
        )}
      </div>

      {error && <div className={styles.error}>{error}</div>}

      {ret.status === "draft" && (
        <div className={styles.notice}>
          This return is a <strong>draft</strong>. Completing it will:
          <ul style={{ marginTop: 6, marginBottom: 0, paddingLeft: 20 }}>
            <li>
              Deduct the returned quantities from stock at{" "}
              <strong>{ret.location.name}</strong>
            </li>
            <li>
              Reduce the outstanding balance on receipt{" "}
              <strong>{ret.goodsReceipt.receiptNumber}</strong> by{" "}
              {formatNaira(ret.totalCredit)}
            </li>
            <li>
              Store any leftover amount as a supplier credit note
            </li>
          </ul>
        </div>
      )}

      <div className={styles.kpis}>
        <div className={styles.kpi}>
          <div className={styles.kpiLabel}>Total credit</div>
          <div className={styles.kpiValue}>{formatNaira(ret.totalCredit)}</div>
        </div>
        <div className={styles.kpi}>
          <div className={styles.kpiLabel}>Applied to receipt</div>
          <div className={styles.kpiValue}>
            {formatNaira(ret.appliedToReceipt)}
          </div>
        </div>
        <div className={styles.kpi}>
          <div className={styles.kpiLabel}>Supplier credit note</div>
          <div className={styles.kpiValue}>
            {formatNaira(ret.creditNoteAmount)}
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
            <strong>Supplier</strong> · {ret.supplier.name}
            {ret.supplier.phone ? ` (${ret.supplier.phone})` : ""}
          </div>
          <div>
            <strong>Created</strong> · {ret.createdBy} ·{" "}
            <span className={styles.muted}>
              {new Date(ret.createdAt).toLocaleString("en-NG", {
                dateStyle: "medium",
                timeStyle: "short",
              })}
            </span>
          </div>
          {ret.completedAt && (
            <div>
              <strong>Completed</strong> · {ret.completedBy} ·{" "}
              <span className={styles.muted}>
                {new Date(ret.completedAt).toLocaleString("en-NG", {
                  dateStyle: "medium",
                  timeStyle: "short",
                })}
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
              <th className={styles.num}>Unit cost</th>
              <th className={styles.num}>Credit</th>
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
                <td className={styles.num}>{formatNaira(l.unitCost)}</td>
                <td className={styles.num}>{formatNaira(l.lineCredit)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {ret.creditNote && (
        <div className={styles.card}>
          <div className={styles.cardHeader}>
            <h2 className={styles.cardTitle}>Supplier credit note</h2>
          </div>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr 1fr",
              gap: 16,
              fontSize: 13,
            }}
          >
            <div>
              <div className={styles.muted}>Original amount</div>
              <div style={{ fontWeight: 600 }}>
                {formatNaira(ret.creditNote.amount)}
              </div>
            </div>
            <div>
              <div className={styles.muted}>Remaining</div>
              <div style={{ fontWeight: 600 }}>
                {formatNaira(ret.creditNote.remaining)}
              </div>
            </div>
            <div>
              <div className={styles.muted}>Status</div>
              <div style={{ fontWeight: 600, textTransform: "capitalize" }}>
                {ret.creditNote.status}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
