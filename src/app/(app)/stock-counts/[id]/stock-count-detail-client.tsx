"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import styles from "../stock-counts.module.css";
import { formatStock, formatStockDelta } from "@/lib/stock-format";

type Line = {
  id: string;
  variantId: string;
  productName: string;
  sku: string;
  baseUnit: string;
  piecesPerCarton: number | null;
  systemQty: number;
  countedQty: number;
  differenceQty: number;
  notes: string | null;
};

type Count = {
  id: string;
  reference: string;
  status: string;
  notes: string | null;
  rejectReason: string | null;
  createdAt: string;
  submittedAt: string | null;
  approvedAt: string | null;
  location: { id: string; name: string; code: string };
  createdBy: string;
  approvedBy: string | null;
  totalVarianceUnits: number;
  nonZeroLines: number;
  linesCount: number;
  lines: Line[];
};

export default function StockCountDetailClient({
  count,
  canEdit,
  canSubmit,
  canApprove,
}: {
  count: Count;
  canEdit: boolean;
  canSubmit: boolean;
  canApprove: boolean;
}) {
  const router = useRouter();

  // Local editable copy of counted values + saved flags
  const [lines, setLines] = useState<Line[]>(count.lines);
  const [savingLineIds, setSavingLineIds] = useState<Set<string>>(new Set());
  const [savedLineIds, setSavedLineIds] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [approving, setApproving] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const editable = canEdit;

  const totalVariance = lines.reduce((s, l) => s + l.differenceQty, 0);
  const nonZeroCount = lines.filter((l) => Math.abs(l.differenceQty) > 0.001).length;

  async function saveLine(line: Line, newCounted: number) {
    // Optimistic local update
    const diff = Math.round((newCounted - line.systemQty) * 1000) / 1000;
    const previousCounted = line.countedQty;
    const previousDiff = line.differenceQty;

    setLines((ls) =>
      ls.map((l) =>
        l.id === line.id
          ? { ...l, countedQty: newCounted, differenceQty: diff }
          : l
      )
    );

    setSavingLineIds((s) => new Set(s).add(line.id));
    setError(null);
    setSavedLineIds((s) => {
      const next = new Set(s);
      next.delete(line.id);
      return next;
    });

    try {
      const res = await fetch(
        `/api/stock-counts/${count.id}/lines/${line.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ countedQty: newCounted }),
        }
      );
      const json = await res.json();
      if (!res.ok) {
        // Rollback
        setLines((ls) =>
          ls.map((l) =>
            l.id === line.id
              ? { ...l, countedQty: previousCounted, differenceQty: previousDiff }
              : l
          )
        );
        setError(json?.error?.message || "Failed to save line");
        return;
      }
      setSavedLineIds((s) => new Set(s).add(line.id));
    } catch {
      setLines((ls) =>
        ls.map((l) =>
          l.id === line.id
            ? { ...l, countedQty: previousCounted, differenceQty: previousDiff }
            : l
        )
      );
      setError("Network error while saving line");
    } finally {
      setSavingLineIds((s) => {
        const next = new Set(s);
        next.delete(line.id);
        return next;
      });
    }
  }

  function handleCountedChange(
    line: Line,
    newCartons: number,
    newPieces: number
  ) {
    const ppc = line.piecesPerCarton;
    if (ppc == null) return;
    const total = newCartons * ppc + newPieces;
    const newDiff = Math.round((total - line.systemQty) * 1000) / 1000;
    setLines((ls) =>
      ls.map((x) =>
        x.id === line.id
          ? { ...x, countedQty: total, differenceQty: newDiff }
          : x
      )
    );
  }

  async function submit() {
    if (
      !confirm(
        "Submit this stock count for approval? You will not be able to edit lines after this."
      )
    )
      return;
    setActionError(null);
    setSubmitting(true);
    const res = await fetch(`/api/stock-counts/${count.id}/submit`, {
      method: "POST",
    });
    const json = await res.json();
    setSubmitting(false);
    if (!res.ok) {
      setActionError(json?.error?.message || "Failed to submit");
      return;
    }
    router.refresh();
  }

  async function approve() {
    const reason = window.prompt(
      "Optional: reason / note for approving this adjustment"
    );
    if (reason === null) return;
    setActionError(null);
    setApproving(true);
    const res = await fetch(`/api/stock-counts/${count.id}/approve`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reason: reason || undefined }),
    });
    const json = await res.json();
    setApproving(false);
    if (!res.ok) {
      setActionError(json?.error?.message || "Failed to approve");
      return;
    }
    router.refresh();
  }

  async function reject() {
    const reason = window.prompt("Reason for rejection? (required)");
    if (!reason || reason.trim().length < 3) return;
    setActionError(null);
    setRejecting(true);
    const res = await fetch(`/api/stock-counts/${count.id}/reject`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reason: reason.trim() }),
    });
    const json = await res.json();
    setRejecting(false);
    if (!res.ok) {
      setActionError(json?.error?.message || "Failed to reject");
      return;
    }
    router.refresh();
  }

  function badgeClass(s: string) {
    if (s === "draft") return styles.badgeDraft;
    if (s === "submitted") return styles.badgeSubmitted;
    if (s === "approved") return styles.badgeApproved;
    return styles.badgeRejected;
  }

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div>
          <Link
            href="/stock-counts"
            className={styles.secondaryBtn}
            style={{ padding: "4px 10px", fontSize: 12 }}
          >
            ← Back
          </Link>
          <h1 className={styles.title} style={{ marginTop: 12 }}>
            {count.reference}
            <span
              className={`${styles.badge} ${badgeClass(count.status)}`}
              style={{ marginLeft: 12, verticalAlign: "middle" }}
            >
              {count.status}
            </span>
          </h1>
          <p className={styles.subtitle}>
            {count.location.name} ({count.location.code}) · Created by {count.createdBy} ·{" "}
            {new Date(count.createdAt).toLocaleString("en-NG", {
              dateStyle: "medium",
              timeStyle: "short",
            })}
          </p>
        </div>

        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {canSubmit && (
            <button
              className={styles.primaryBtn}
              onClick={submit}
              disabled={submitting}
            >
              {submitting ? "Submitting…" : "Submit for approval"}
            </button>
          )}
          {canApprove && (
            <>
              <button
                className={styles.primaryBtn}
                onClick={approve}
                disabled={approving}
              >
                {approving ? "Approving…" : "Approve & adjust stock"}
              </button>
              <button
                className={styles.dangerBtn}
                onClick={reject}
                disabled={rejecting}
              >
                {rejecting ? "Rejecting…" : "Reject"}
              </button>
            </>
          )}
        </div>
      </div>

      {actionError && <div className={styles.error}>{actionError}</div>}
      {error && <div className={styles.error}>{error}</div>}

      {count.status === "draft" && (
        <div className={styles.notice}>
          Edit the <strong>counted quantity</strong> for each line. Lines that differ from the
          system quantity will post a stock adjustment when this count is approved.
        </div>
      )}

      {count.status === "submitted" && (
        <div className={styles.warn}>
          Submitted by {count.createdBy} on{" "}
          {count.submittedAt
            ? new Date(count.submittedAt).toLocaleString("en-NG", {
                dateStyle: "medium",
                timeStyle: "short",
              })
            : "—"}
          . Waiting for manager approval.
        </div>
      )}

      {count.status === "rejected" && count.rejectReason && (
        <div className={styles.error}>
          Rejected: {count.rejectReason}
        </div>
      )}

      {count.status === "approved" && (
        <div className={styles.notice}>
          Approved by {count.approvedBy} on{" "}
          {count.approvedAt
            ? new Date(count.approvedAt).toLocaleString("en-NG", {
                dateStyle: "medium",
                timeStyle: "short",
              })
            : "—"}
          . Stock has been adjusted to match the physical count.
        </div>
      )}

      {/* KPIs */}
      <div className={styles.kpis}>
        <div className={styles.kpi}>
          <div className={styles.kpiLabel}>Lines counted</div>
          <div className={styles.kpiValue}>{count.linesCount}</div>
        </div>
        <div className={styles.kpi}>
          <div className={styles.kpiLabel}>Lines with variance</div>
          <div className={styles.kpiValue}>{nonZeroCount}</div>
        </div>
        <div className={styles.kpi}>
          <div className={styles.kpiLabel}>Total variance (units)</div>
          <div
            className={styles.kpiValue}
            style={{
              color:
                Math.abs(totalVariance) < 0.001
                  ? undefined
                  : totalVariance > 0
                  ? "var(--color-success-fg)"
                  : "var(--color-danger-fg)",
            }}
          >
            {totalVariance > 0 ? "+" : ""}
            {totalVariance.toFixed(3).replace(/\.?0+$/, "")}
          </div>
        </div>
      </div>

      {/* Notes */}
      {count.notes && (
        <div className={styles.card}>
          <div className={styles.cardHeader}>
            <h2 className={styles.cardTitle}>Notes</h2>
          </div>
          <div style={{ fontSize: 13 }}>{count.notes}</div>
        </div>
      )}

      {/* Lines */}
      <div className={styles.card} style={{ padding: 0 }}>
        <div
          className={styles.cardHeader}
          style={{ padding: "16px 20px", marginBottom: 0 }}
        >
          <h2 className={styles.cardTitle}>Count sheet</h2>
        </div>

        <table className={styles.table} style={{ border: "none", borderRadius: 0 }}>
          <thead>
            <tr>
              <th>Product</th>
              <th className={styles.num}>System</th>
              <th className={styles.num}>Counted</th>
              <th className={styles.num}>Difference</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((l) => {
              const diff = l.differenceQty;
              const diffClass =
                Math.abs(diff) < 0.001
                  ? styles.diffZero
                  : diff > 0
                  ? styles.diffPos
                  : styles.diffNeg;
              const isSaving = savingLineIds.has(l.id);
              const isSaved = savedLineIds.has(l.id);
              const changed = Math.abs(l.countedQty - l.systemQty) > 0.001;

              return (
                <tr key={l.id}>
                  <td>
                    <strong>{l.productName}</strong>
                    <div className={styles.muted}>
                      <span className={styles.code}>{l.sku}</span> · {l.baseUnit}
                      {isSaving && " · saving…"}
                      {isSaved && !isSaving && " · saved"}
                    </div>
                  </td>
                  <td className={styles.num}>
                    {formatStock(l.systemQty, l.piecesPerCarton, l.baseUnit)}
                  </td>
                  <td className={styles.num}>
                    {l.piecesPerCarton == null ? (
                      /* LEGACY: single input */
                      editable ? (
                        <input
                          className={`${styles.countInput} ${changed ? styles.changed : ""}`}
                          type="number"
                          step="0.001"
                          min="0"
                          value={l.countedQty}
                          onChange={(e) => {
                            const v = Number(e.target.value);
                            const newDiff = Math.round((v - l.systemQty) * 1000) / 1000;
                            setLines((ls) =>
                              ls.map((x) =>
                                x.id === l.id
                                  ? { ...x, countedQty: v, differenceQty: newDiff }
                                  : x
                              )
                            );
                          }}
                          onBlur={(e) => {
                            const v = Number(e.target.value);
                            if (!Number.isFinite(v) || v < 0) {
                              setLines((ls) =>
                                ls.map((x) =>
                                  x.id === l.id
                                    ? {
                                        ...x,
                                        countedQty: x.systemQty,
                                        differenceQty: 0,
                                      }
                                    : x
                                )
                              );
                              return;
                            }
                            saveLine(l, v);
                          }}
                        />
                      ) : (
                        <span style={{ fontWeight: 600 }}>
                          {formatStock(l.countedQty, null, l.baseUnit)}
                        </span>
                      )
                    ) : (
                      /* PIECE-TRACKED: dual counter */
                      editable ? (
                        <div
                          style={{
                            display: "flex",
                            gap: 4,
                            alignItems: "center",
                            justifyContent: "flex-end",
                          }}
                        >
                          <span style={{ fontSize: 10, color: "var(--color-text-muted)" }}>ctn</span>
                          <input
                            className={`${styles.countInput} ${changed ? styles.changed : ""}`}
                            type="number"
                            step="1"
                            min="0"
                            style={{ width: 60 }}
                            value={Math.floor(l.countedQty / l.piecesPerCarton)}
                            onChange={(e) => {
                              const newCartons = Math.max(
                                0,
                                Math.floor(Number(e.target.value) || 0)
                              );
                              const newPieces =
                                l.countedQty % l.piecesPerCarton!;
                              handleCountedChange(l, newCartons, newPieces);
                            }}
                            onBlur={() => saveLine(l, l.countedQty)}
                          />
                          <span style={{ fontSize: 10, color: "var(--color-text-muted)" }}>pcs</span>
                          <input
                            className={`${styles.countInput} ${changed ? styles.changed : ""}`}
                            type="number"
                            step="1"
                            min="0"
                            max={l.piecesPerCarton - 1}
                            style={{ width: 55 }}
                            value={l.countedQty % l.piecesPerCarton}
                            onChange={(e) => {
                              const maxPieces = l.piecesPerCarton! - 1;
                              const newPieces = Math.max(
                                0,
                                Math.min(
                                  maxPieces,
                                  Math.floor(Number(e.target.value) || 0)
                                )
                              );
                              const newCartons = Math.floor(
                                l.countedQty / l.piecesPerCarton!
                              );
                              handleCountedChange(l, newCartons, newPieces);
                            }}
                            onBlur={() => saveLine(l, l.countedQty)}
                          />
                        </div>
                      ) : (
                        <span style={{ fontWeight: 600 }}>
                          {formatStock(l.countedQty, l.piecesPerCarton, l.baseUnit)}
                        </span>
                      )
                    )}
                  </td>
                  <td className={`${styles.num} ${diffClass}`}>
                    {formatStockDelta(diff, l.piecesPerCarton, l.baseUnit)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
