"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import styles from "../../../purchases.module.css";
import { formatNaira } from "@/lib/utils";

type Receipt = {
  id: string;
  receiptNumber: string;
  status: string;
  receivedAt: string;
  confirmedAt: string | null;
  extraCostAmount: number;
  extraCostMethod: string;
  extraCostNotes: string | null;
  notes: string | null;
  totalAmount: number;
  paidTotal: number;
  balanceDue: number;
  location: { name: string; code: string };
  receivedBy: string;
  supplier: { name: string };
  poNumber: string;
};

type Line = {
  id: string;
  productName: string;
  sku: string;
  baseUnit: string;
  acceptedQty: number;
  damagedQty: number;
  unitCost: number;
  allocatedCost: number;
};

export default function ReceiptDetailClient({
  poId,
  receipt,
  lines,
  canConfirm,
}: {
  poId: string;
  receipt: Receipt;
  lines: Line[];
  canConfirm: boolean;
}) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isPending = receipt.status === "pending";

  function badgeClass(s: string) {
    if (s === "pending") return styles.badgePending;
    if (s === "confirmed") return styles.badgeConfirmed;
    return styles.badgeCancelled;
  }

  async function confirm() {
    setError(null);
    setConfirming(true);
    const res = await fetch(`/api/goods-receipts/${receipt.id}/confirm`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idempotencyKey: crypto.randomUUID() }),
    });
    const json = await res.json();
    setConfirming(false);
    if (!res.ok) {
      setError(json?.error?.message || "Failed to confirm");
      return;
    }
    router.refresh();
  }

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div>
          <Link href={`/purchases/${poId}`} className={styles.secondaryBtn} style={{ padding: "4px 10px", fontSize: 12 }}>
            ← Back to PO
          </Link>
          <h1 className={styles.title} style={{ marginTop: 12 }}>
            {receipt.receiptNumber}
            <span className={`${styles.badge} ${badgeClass(receipt.status)}`} style={{ marginLeft: 12, verticalAlign: "middle" }}>
              {receipt.status}
            </span>
          </h1>
          <p className={styles.subtitle}>
            {receipt.supplier.name} · {receipt.poNumber} · {receipt.location.name} ({receipt.location.code})
          </p>
        </div>
        {isPending && canConfirm && (
          <button className={styles.primaryBtn} onClick={confirm} disabled={confirming}>
            {confirming ? "Confirming…" : "Confirm & post to stock"}
          </button>
        )}
      </div>

      {error && <div className={styles.error}>{error}</div>}

      {isPending && (
        <div className={styles.notice}>
          This receipt is <strong>pending</strong>. Confirming will:
          <ul style={{ marginTop: 6, marginBottom: 0, paddingLeft: 20 }}>
            <li>Increase stock by the <strong>accepted</strong> quantities</li>
            <li>Allocate extra cost across lines using the <strong>{receipt.extraCostMethod === "by_qty" ? "quantity" : "value"}</strong> method</li>
            <li>Update each variant&apos;s weighted-average cost at {receipt.location.name}</li>
            <li>Create a supplier payable of the total</li>
          </ul>
        </div>
      )}

      <div className={styles.card}>
        <div className={styles.cardHeader}>
          <h2 className={styles.cardTitle}>Receipt details</h2>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 16, fontSize: 13 }}>
          <div>
            <div className={styles.muted}>Received at</div>
            <div>{new Date(receipt.receivedAt).toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" })}</div>
          </div>
          <div>
            <div className={styles.muted}>Received by</div>
            <div>{receipt.receivedBy}</div>
          </div>
          {receipt.confirmedAt && (
            <div>
              <div className={styles.muted}>Confirmed at</div>
              <div>{new Date(receipt.confirmedAt).toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" })}</div>
            </div>
          )}
        </div>
      </div>

      <div className={styles.card}>
        <div className={styles.cardHeader}>
          <h2 className={styles.cardTitle}>Items</h2>
        </div>
        <table className={styles.table} style={{ border: "none", borderRadius: 0 }}>
          <thead>
            <tr>
              <th>Product</th>
              <th className={styles.num}>Accepted</th>
              <th className={styles.num}>Damaged</th>
              <th className={styles.num}>Unit cost</th>
              <th className={styles.num}>Allocated extra</th>
              <th className={styles.num}>Landed unit cost</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((l) => {
              const landed = l.acceptedQty > 0 ? l.unitCost + l.allocatedCost / l.acceptedQty : l.unitCost;
              return (
                <tr key={l.id}>
                  <td>
                    <strong>{l.productName}</strong>
                    <div className={styles.muted}>{l.sku} · {l.baseUnit}</div>
                  </td>
                  <td className={styles.num}>{l.acceptedQty}</td>
                  <td className={styles.num}>{l.damagedQty > 0 ? l.damagedQty : "—"}</td>
                  <td className={styles.num}>{formatNaira(l.unitCost)}</td>
                  <td className={styles.num}>{l.allocatedCost > 0 ? formatNaira(l.allocatedCost) : "—"}</td>
                  <td className={styles.num}><strong>{formatNaira(landed)}</strong></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className={styles.card}>
        <div className={styles.cardHeader}>
          <h2 className={styles.cardTitle}>Costs</h2>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", padding: "4px 0", fontSize: 13 }}>
          <span>Extra cost amount</span>
          <strong>{formatNaira(receipt.extraCostAmount)}</strong>
        </div>
        {receipt.extraCostNotes && (
          <div className={styles.muted} style={{ marginTop: 4 }}>Notes: {receipt.extraCostNotes}</div>
        )}
        <div style={{ display: "flex", justifyContent: "space-between", padding: "8px 0", fontSize: 15, borderTop: "1px solid var(--color-border)", marginTop: 8 }}>
          <span>Total (receipt value + extra cost)</span>
          <strong>{formatNaira(receipt.totalAmount)}</strong>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", padding: "4px 0", fontSize: 13 }}>
          <span>Paid</span>
          <strong>{formatNaira(receipt.paidTotal)}</strong>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", padding: "4px 0", fontSize: 13, color: receipt.balanceDue > 0.001 ? "var(--color-danger-fg)" : "var(--color-success-fg)" }}>
          <span>Balance owing</span>
          <strong>{formatNaira(receipt.balanceDue)}</strong>
        </div>
      </div>

      {receipt.notes && (
        <div className={styles.card}>
          <div className={styles.cardHeader}>
            <h2 className={styles.cardTitle}>Notes</h2>
          </div>
          <div style={{ fontSize: 13 }}>{receipt.notes}</div>
        </div>
      )}
    </div>
  );
}
