"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import styles from "../transfers.module.css";
import { formatStock } from "@/lib/stock-format";
import DispatchModal from "./dispatch-modal";
import ReceiveModal from "./receive-modal";
import ResolveModal from "./resolve-modal";

type Transfer = {
  id: string;
  transferNumber: string;
  status: string;
  notes: string | null;
  source: { id: string; name: string; code: string };
  destination: { id: string; name: string; code: string };
  requestedBy: string;
  approvedBy: string | null;
  dispatchedBy: string | null;
  receivedBy: string | null;
  createdAt: string;
  approvedAt: string | null;
  dispatchedAt: string | null;
  receivedAt: string | null;
};

type Line = {
  id: string;
  productName: string;
  sku: string;
  baseUnit: string;
  piecesPerCarton: number | null;
  piecesPerCartonSnap: number | null;
  requestedQty: number;
  dispatchedQty: number;
  receivedQty: number;
  discrepancyQty: number;
};

type Receipt = {
  id: string;
  receiptNumber: string;
  receivedBy: string;
  receivedAt: string;
};

export default function TransferDetailClient({
  transfer,
  lines,
  receipts,
  canApprove,
  canDispatch,
  canReceive,
  canResolve,
}: {
  transfer: Transfer;
  lines: Line[];
  receipts: Receipt[];
  canApprove: boolean;
  canDispatch: boolean;
  canReceive: boolean;
  canResolve: boolean;
}) {
  const router = useRouter();
  const [dispatching, setDispatching] = useState(false);
  const [receiving, setReceiving] = useState(false);
  const [resolving, setResolving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function badgeClass(s: string) {
    if (s === "draft") return styles.badgeDraft;
    if (s === "approved") return styles.badgeApproved;
    if (s === "dispatched") return styles.badgeDispatched;
    if (s === "partially_received") return styles.badgePartial;
    if (s === "received") return styles.badgeReceived;
    if (s === "discrepancy") return styles.badgeDiscrepancy;
    return styles.badgeCancelled;
  }

  const showApprove = transfer.status === "draft" && canApprove;
  const showDispatch = transfer.status === "approved" && canDispatch;
  const showReceive =
    (transfer.status === "dispatched" || transfer.status === "partially_received") && canReceive;
  const showResolve =
    (transfer.status === "dispatched" || transfer.status === "partially_received") &&
    canResolve &&
    lines.some((l) => l.dispatchedQty > l.receivedQty);

  async function approve() {
    setError(null);
    const res = await fetch(`/api/transfers/${transfer.id}/approve`, { method: "POST" });
    const json = await res.json();
    if (!res.ok) { setError(json?.error?.message || "Failed"); return; }
    router.refresh();
  }

  // Stepper progress
  const steps = ["draft", "approved", "dispatched", "received"];
  const statusIndex = (() => {
    if (transfer.status === "draft") return 0;
    if (transfer.status === "approved") return 1;
    if (transfer.status === "dispatched" || transfer.status === "partially_received") return 2;
    if (transfer.status === "received") return 3;
    return -1;
  })();

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div>
          <Link href="/transfers" className={styles.secondaryBtn} style={{ padding: "4px 10px", fontSize: 12 }}>← Back</Link>
          <h1 className={styles.title} style={{ marginTop: 12 }}>
            {transfer.transferNumber}
            <span className={`${styles.badge} ${badgeClass(transfer.status)}`} style={{ marginLeft: 12, verticalAlign: "middle" }}>
              {transfer.status.replace(/_/g, " ")}
            </span>
          </h1>
          <p className={styles.subtitle}>
            {transfer.source.name} ({transfer.source.code}) → {transfer.destination.name} ({transfer.destination.code})
          </p>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          {showApprove && (
            <button className={styles.primaryBtn} onClick={approve}>Approve</button>
          )}
          {showDispatch && (
            <button className={styles.primaryBtn} onClick={() => setDispatching(true)}>Dispatch</button>
          )}
          {showReceive && (
            <button className={styles.primaryBtn} onClick={() => setReceiving(true)}>Receive</button>
          )}
          {showResolve && (
            <button className={styles.secondaryBtn} onClick={() => setResolving(true)}>Resolve discrepancy</button>
          )}
        </div>
      </div>

      {error && <div className={styles.error}>{error}</div>}

      {/* Stepper */}
      <div className={styles.stepper}>
        {steps.map((s, i) => {
          const done = i < statusIndex;
          const current = i === statusIndex;
          return (
            <div key={s} className={styles.step}>
              <div className={`${styles.stepDot} ${done ? styles.stepDotDone : current ? styles.stepDotCurrent : ""}`}>
                {done ? "✓" : i + 1}
              </div>
              <div className={`${styles.stepLabel} ${done ? styles.stepLabelDone : ""}`}>{s}</div>
            </div>
          );
        })}
      </div>

      <div className={styles.card}>
        <div className={styles.cardHeader}>
          <h2 className={styles.cardTitle}>Timeline</h2>
        </div>
        <div style={{ fontSize: 13, display: "grid", gap: 8 }}>
          <div><strong>Requested by</strong> {transfer.requestedBy} · {new Date(transfer.createdAt).toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" })}</div>
          {transfer.approvedBy && (
            <div><strong>Approved by</strong> {transfer.approvedBy} · {transfer.approvedAt && new Date(transfer.approvedAt).toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" })}</div>
          )}
          {transfer.dispatchedBy && (
            <div><strong>Dispatched by</strong> {transfer.dispatchedBy} · {transfer.dispatchedAt && new Date(transfer.dispatchedAt).toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" })}</div>
          )}
          {transfer.receivedBy && (
            <div><strong>Last received by</strong> {transfer.receivedBy} · {transfer.receivedAt && new Date(transfer.receivedAt).toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" })}</div>
          )}
        </div>
      </div>

      {transfer.notes && (
        <div className={styles.notice}>Notes: {transfer.notes}</div>
      )}

      <div className={styles.card}>
        <div className={styles.cardHeader}>
          <h2 className={styles.cardTitle}>Products</h2>
        </div>
        <table className={styles.table} style={{ border: "none", borderRadius: 0 }}>
          <thead>
            <tr>
              <th>Product</th>
              <th className={styles.num}>Requested</th>
              <th className={styles.num}>Dispatched</th>
              <th className={styles.num}>Received</th>
              <th className={styles.num}>Outstanding</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((l) => {
              const outstanding = Math.max(0, l.dispatchedQty - l.receivedQty);
              const rowClass =
                l.receivedQty === 0 ? styles.muted :
                outstanding > 0.001 ? styles.badgeDiscrepancy : "";
              return (
                <tr key={l.id} className={rowClass}>
                  <td>
                    <strong>{l.productName}</strong>
                    <div className={styles.muted}>{l.sku} · {l.baseUnit}</div>
                  </td>
                  <td className={styles.num}>
                    {formatStock(l.requestedQty, l.piecesPerCartonSnap ?? l.piecesPerCarton, l.baseUnit)}
                  </td>
                  <td className={styles.num}>
                    {formatStock(l.dispatchedQty, l.piecesPerCartonSnap ?? l.piecesPerCarton, l.baseUnit)}
                  </td>
                  <td className={styles.num}>
                    {formatStock(l.receivedQty, l.piecesPerCartonSnap ?? l.piecesPerCarton, l.baseUnit)}
                  </td>
                  <td className={styles.num}>
                    {outstanding > 0.001 ? (
                      <span style={{ color: "var(--color-danger-fg)", fontWeight: 600 }}>
                        {formatStock(outstanding, l.piecesPerCartonSnap ?? l.piecesPerCarton, l.baseUnit)}
                      </span>
                    ) : (
                      <span className={styles.muted}>—</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {receipts.length > 0 && (
        <div className={styles.card}>
          <div className={styles.cardHeader}>
            <h2 className={styles.cardTitle}>Receipts</h2>
          </div>
          <div style={{ fontSize: 13 }}>
            {receipts.map((r) => (
              <div key={r.id} style={{ padding: "6px 0", borderBottom: "1px solid var(--color-border)" }}>
                <strong>{r.receiptNumber}</strong> · {r.receivedBy} ·{" "}
                <span className={styles.muted}>
                  {new Date(r.receivedAt).toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" })}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {dispatching && (
        <DispatchModal
          transferId={transfer.id}
          lines={lines}
          sourceName={transfer.source.name}
          onClose={() => setDispatching(false)}
          onSaved={() => { setDispatching(false); router.refresh(); }}
        />
      )}

      {receiving && (
        <ReceiveModal
          transferId={transfer.id}
          lines={lines}
          destinationName={transfer.destination.name}
          onClose={() => setReceiving(false)}
          onSaved={() => { setReceiving(false); router.refresh(); }}
        />
      )}

      {resolving && (
        <ResolveModal
          transferId={transfer.id}
          lines={lines}
          onClose={() => setResolving(false)}
          onSaved={() => { setResolving(false); router.refresh(); }}
        />
      )}
    </div>
  );
}
