"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import styles from "../purchases.module.css";
import { formatNaira } from "@/lib/utils";
import { formatStock } from "@/lib/stock-format";
import ReceiveModal from "./receive-modal";

type PO = {
  id: string;
  orderNumber: string;
  status: string;
  notes: string | null;
  destinationId: string | null;
  supplierId: string;
  supplierName: string;
  destinationName: string | null;
  destinationCode: string | null;
};

type Line = {
  id: string;
  productName: string;
  sku: string;
  baseUnit: string;
  piecesPerCarton: number | null;
  orderedQty: number;
  unitCost: number;
  receivedQty: number;
  damagedQty: number;
  outstandingQty: number;
};

type Receipt = {
  id: string;
  receiptNumber: string;
  status: string;
  receivedAt: string;
  confirmedAt: string | null;
  totalAmount: number;
  balanceDue: number;
};

export default function PODetailClient({
  po,
  lines,
  receipts,
  canApprove,
  canReceive,
}: {
  po: PO;
  lines: Line[];
  receipts: Receipt[];
  canApprove: boolean;
  canReceive: boolean;
}) {
  const router = useRouter();
  const [approving, setApproving] = useState(false);
  const [receiveOpen, setReceiveOpen] = useState(false);

  const canBeApproved = po.status === "draft" && canApprove;
  const canBeReceived =
    (po.status === "approved" || po.status === "partially_received") && canReceive;

  async function approve() {
    setApproving(true);
    const res = await fetch(`/api/purchase-orders/${po.id}/approve`, { method: "POST" });
    setApproving(false);
    if (!res.ok) return;
    router.refresh();
  }

  function badgeClass(s: string) {
    if (s === "draft") return styles.badgeDraft;
    if (s === "approved") return styles.badgeApproved;
    if (s === "partially_received") return styles.badgePartial;
    if (s === "received") return styles.badgeReceived;
    if (s === "pending") return styles.badgePending;
    if (s === "confirmed") return styles.badgeConfirmed;
    return styles.badgeCancelled;
  }

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div>
          <Link href="/purchases" className={styles.secondaryBtn} style={{ padding: "4px 10px", fontSize: 12 }}>
            ← Back
          </Link>
          <h1 className={styles.title} style={{ marginTop: 12 }}>
            {po.orderNumber}
            <span className={`${styles.badge} ${badgeClass(po.status)}`} style={{ marginLeft: 12, verticalAlign: "middle" }}>
              {po.status.replace("_", " ")}
            </span>
          </h1>
          <p className={styles.subtitle}>
            {po.supplierName} → {po.destinationName ?? "—"}{po.destinationCode ? ` (${po.destinationCode})` : ""}
          </p>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          {canBeApproved && (
            <button className={styles.primaryBtn} onClick={approve} disabled={approving}>
              {approving ? "Approving…" : "Approve PO"}
            </button>
          )}
          {canBeReceived && (
            <button className={styles.primaryBtn} onClick={() => setReceiveOpen(true)}>
              Receive goods
            </button>
          )}
        </div>
      </div>

      {po.notes && <div className={styles.notice}>Notes: {po.notes}</div>}

      <div className={styles.card}>
        <div className={styles.cardHeader}>
          <h2 className={styles.cardTitle}>Ordered items</h2>
        </div>
        <table className={styles.table} style={{ border: "none", borderRadius: 0 }}>
          <thead>
            <tr>
              <th>Product</th>
              <th className={styles.num}>Ordered</th>
              <th className={styles.num}>Received</th>
              <th className={styles.num}>Damaged</th>
              <th className={styles.num}>Outstanding</th>
              <th className={styles.num}>Unit cost</th>
              <th className={styles.num}>Line total</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((l) => (
              <tr key={l.id}>
                <td>
                  <strong>{l.productName}</strong>
                  <div className={styles.muted}>{l.sku} · {l.baseUnit}</div>
                </td>
                <td className={styles.num}>{l.orderedQty}</td>
                <td className={styles.num}>
                  {formatStock(l.receivedQty, l.piecesPerCarton, l.baseUnit)}
                </td>
                <td className={styles.num}>
                  {l.damagedQty > 0
                    ? formatStock(l.damagedQty, l.piecesPerCarton, l.baseUnit)
                    : "—"}
                </td>
                <td className={styles.num}>
                  {formatStock(l.outstandingQty, l.piecesPerCarton, l.baseUnit)}
                </td>
                <td className={styles.num}>{formatNaira(l.unitCost)}</td>
                <td className={styles.num}>{formatNaira(l.orderedQty * l.unitCost)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className={styles.card}>
        <div className={styles.cardHeader}>
          <h2 className={styles.cardTitle}>Goods receipts</h2>
        </div>
        {receipts.length === 0 ? (
          <div className={styles.muted}>No receipts yet.</div>
        ) : (
          <table className={styles.table} style={{ border: "none", borderRadius: 0 }}>
            <thead>
              <tr>
                <th>Receipt</th>
                <th>Status</th>
                <th>Received</th>
                <th className={styles.num}>Total</th>
                <th className={styles.num}>Balance</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {receipts.map((r) => (
                <tr key={r.id}>
                  <td>{r.receiptNumber}</td>
                  <td><span className={`${styles.badge} ${badgeClass(r.status)}`}>{r.status}</span></td>
                  <td className={styles.muted}>
                    {new Date(r.receivedAt).toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" })}
                  </td>
                  <td className={styles.num}>{formatNaira(r.totalAmount)}</td>
                  <td className={styles.num}>{formatNaira(r.balanceDue)}</td>
                  <td>
                    <Link href={`/purchases/${po.id}/receipts/${r.id}`} className={styles.link}>
                      View
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {receiveOpen && (
        <ReceiveModal
          poId={po.id}
          lines={lines}
          onClose={() => setReceiveOpen(false)}
          onSaved={(receiptId) => {
            setReceiveOpen(false);
            router.push(`/purchases/${po.id}/receipts/${receiptId}`);
            router.refresh();
          }}
        />
      )}
    </div>
  );
}
