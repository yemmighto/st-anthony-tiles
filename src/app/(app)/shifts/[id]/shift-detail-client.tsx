"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import styles from "../shifts.module.css";
import { formatNaira } from "@/lib/utils";

type Shift = {
  id: string;
  shiftNumber: string;
  status: string;
  location: { id: string; name: string; code: string };
  cashier: { id: string; name: string };
  openingCash: number;
  expectedClosingCash: number | null;
  actualClosingCash: number | null;
  variance: number | null;
  openedAt: string;
  closedAt: string | null;
  openNotes: string | null;
  closeNotes: string | null;
  reviewedAt: string | null;
  reviewedBy: string | null;
  reviewAction: string | null;
  reviewNotes: string | null;
};

type Breakdown = {
  openingCash: number;
  cashSales: number;
  cashCustomerPayments: number;
  cashExpenses: number;
  salesCount: number;
  paymentsCount: number;
  expensesCount: number;
  expected: number;
};

export default function ShiftDetailClient({
  shift,
  breakdown,
  isOwnShift,
  canClose,
  canReview,
}: {
  shift: Shift;
  breakdown: Breakdown;
  isOwnShift: boolean;
  canClose: boolean;
  canReview: boolean;
}) {
  const router = useRouter();
  const [closeOpen, setCloseOpen] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);

  function badgeClass(s: string) {
    if (s === "open") return styles.badgeOpen;
    if (s === "closed") return styles.badgeClosed;
    return styles.badgeReviewed;
  }

  const variance = shift.variance ?? 0;
  const hasVariance = shift.status !== "open" && Math.abs(variance) > 0.01;

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div>
          <Link
            href="/shifts"
            className={styles.secondaryBtn}
            style={{ padding: "4px 10px", fontSize: 12 }}
          >
            ← Back
          </Link>
          <h1 className={styles.title} style={{ marginTop: 12 }}>
            {shift.shiftNumber}
            <span
              className={`${styles.badge} ${badgeClass(shift.status)}`}
              style={{ marginLeft: 12, verticalAlign: "middle" }}
            >
              {shift.status}
            </span>
          </h1>
          <p className={styles.subtitle}>
            {shift.cashier.name} · {shift.location.name} ({shift.location.code})
          </p>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          {canClose && (
            <button className={styles.primaryBtn} onClick={() => setCloseOpen(true)}>
              Close shift
            </button>
          )}
          {canReview && (
            <button className={styles.primaryBtn} onClick={() => setReviewOpen(true)}>
              Review
            </button>
          )}
          {shift.status === "open" && !isOwnShift && (
            <div className={styles.notice} style={{ margin: 0 }}>
              Only {shift.cashier.name} can close this shift.
            </div>
          )}
        </div>
      </div>

      <div className={styles.kpis}>
        <div className={styles.kpi}>
          <div className={styles.kpiLabel}>Opening cash</div>
          <div className={styles.kpiValue}>{formatNaira(shift.openingCash)}</div>
        </div>
        <div className={styles.kpi}>
          <div className={styles.kpiLabel}>Expected cash</div>
          <div className={styles.kpiValue}>{formatNaira(breakdown.expected)}</div>
        </div>
        {shift.actualClosingCash != null && (
          <div className={styles.kpi}>
            <div className={styles.kpiLabel}>Actual count</div>
            <div className={styles.kpiValue}>
              {formatNaira(shift.actualClosingCash)}
            </div>
          </div>
        )}
        {shift.variance != null && (
          <div className={styles.kpi}>
            <div className={styles.kpiLabel}>Variance</div>
            <div
              className={`${styles.kpiValue} ${styles.kpiBig} ${
                Math.abs(variance) < 0.01 ? "" : variance > 0 ? styles.pos : styles.neg
              }`}
            >
              {formatNaira(variance)}
            </div>
          </div>
        )}
      </div>

      {hasVariance && (
        <div className={styles.error}>
          ⚠️ Cash variance of <strong>{formatNaira(Math.abs(variance))}</strong>{" "}
          {variance > 0 ? "over" : "short"}. Requires manager review.
        </div>
      )}

      <div className={styles.card}>
        <div className={styles.cardHeader}>
          <h2 className={styles.cardTitle}>Cash breakdown</h2>
        </div>
        <div className={styles.breakdown}>
          <span>Opening cash</span>
          <strong>{formatNaira(breakdown.openingCash)}</strong>
        </div>
        <div className={styles.breakdown}>
          <span>+ Cash sales ({breakdown.salesCount})</span>
          <strong>{formatNaira(breakdown.cashSales)}</strong>
        </div>
        <div className={styles.breakdown}>
          <span>+ Cash customer payments ({breakdown.paymentsCount})</span>
          <strong>{formatNaira(breakdown.cashCustomerPayments)}</strong>
        </div>
        <div className={styles.breakdown}>
          <span>− Approved cash expenses ({breakdown.expensesCount})</span>
          <strong>{formatNaira(breakdown.cashExpenses)}</strong>
        </div>
        <div className={`${styles.breakdown} ${styles.breakdownTotal}`}>
          <span>Expected closing cash</span>
          <strong>{formatNaira(breakdown.expected)}</strong>
        </div>
      </div>

      <div className={styles.card}>
        <div className={styles.cardHeader}>
          <h2 className={styles.cardTitle}>Timeline</h2>
        </div>
        <div style={{ fontSize: 13, display: "grid", gap: 8 }}>
          <div>
            <strong>Opened</strong>{" "}
            {new Date(shift.openedAt).toLocaleString("en-NG", {
              dateStyle: "medium",
              timeStyle: "short",
            })}
          </div>
          {shift.openNotes && (
            <div className={styles.muted}>Open notes: {shift.openNotes}</div>
          )}
          {shift.closedAt && (
            <div>
              <strong>Closed</strong>{" "}
              {new Date(shift.closedAt).toLocaleString("en-NG", {
                dateStyle: "medium",
                timeStyle: "short",
              })}
            </div>
          )}
          {shift.closeNotes && (
            <div className={styles.muted}>Close notes: {shift.closeNotes}</div>
          )}
          {shift.reviewedAt && (
            <div>
              <strong>
                {shift.reviewAction === "approve" ? "Approved" : "Rejected"} by{" "}
                {shift.reviewedBy}
              </strong>{" "}
              ·{" "}
              {new Date(shift.reviewedAt).toLocaleString("en-NG", {
                dateStyle: "medium",
                timeStyle: "short",
              })}
            </div>
          )}
          {shift.reviewNotes && (
            <div className={styles.muted}>Review notes: {shift.reviewNotes}</div>
          )}
        </div>
      </div>

      {closeOpen && (
        <CloseShiftModal
          shiftId={shift.id}
          shiftNumber={shift.shiftNumber}
          expected={breakdown.expected}
          onClose={() => setCloseOpen(false)}
          onSaved={() => {
            setCloseOpen(false);
            router.refresh();
          }}
        />
      )}

      {reviewOpen && (
        <ReviewShiftModal
          shiftId={shift.id}
          shiftNumber={shift.shiftNumber}
          expected={shift.expectedClosingCash ?? 0}
          actual={shift.actualClosingCash ?? 0}
          variance={shift.variance ?? 0}
          onClose={() => setReviewOpen(false)}
          onSaved={() => {
            setReviewOpen(false);
            router.refresh();
          }}
        />
      )}
    </div>
  );
}

function CloseShiftModal({
  shiftId,
  shiftNumber,
  expected,
  onClose,
  onSaved,
}: {
  shiftId: string;
  shiftNumber: string;
  expected: number;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [actualCash, setActualCash] = useState(String(expected.toFixed(2)));
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const variance = Math.round((Number(actualCash) - expected) * 100) / 100;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!Number.isFinite(Number(actualCash)) || Number(actualCash) < 0) {
      setError("Enter actual cash count");
      return;
    }
    setSaving(true);
    const res = await fetch(`/api/shifts/${shiftId}/close`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        actualCash: Number(actualCash),
        notes: notes || undefined,
      }),
    });
    const json = await res.json();
    setSaving(false);
    if (!res.ok) {
      setError(json?.error?.message || "Failed");
      return;
    }
    onSaved();
  }

  return (
    <div
      onClick={(e) => e.target === e.currentTarget && onClose()}
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(16,24,40,0.5)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 100,
        padding: 16,
      }}
    >
      <div
        style={{
          background: "white",
          borderRadius: 16,
          padding: 24,
          width: "100%",
          maxWidth: 520,
          maxHeight: "92vh",
          overflowY: "auto",
          boxShadow: "0 20px 40px rgba(16,24,40,0.2)",
        }}
      >
        <h2 style={{ fontSize: 18, fontWeight: 600, margin: "0 0 20px 0" }}>
          Close shift {shiftNumber}
        </h2>

        {error && <div className={styles.error}>{error}</div>}

        <div className={styles.notice}>
          Count the physical cash in the drawer and enter the total.
        </div>

        <form onSubmit={submit}>
          <div className={styles.field}>
            <label className={styles.label}>Expected cash</label>
            <input
              className={styles.input}
              type="text"
              readOnly
              value={formatNaira(expected)}
              style={{ background: "var(--color-surface-alt)" }}
            />
          </div>

          <div className={styles.field}>
            <label className={styles.label}>Actual cash counted (₦)</label>
            <input
              className={styles.input}
              type="number"
              step="0.01"
              min="0"
              value={actualCash}
              onChange={(e) => setActualCash(e.target.value)}
              autoFocus
            />
          </div>

          <div className={styles.breakdown} style={{ fontSize: 15, paddingTop: 8 }}>
            <span>Variance</span>
            <strong
              className={
                Math.abs(variance) < 0.01 ? "" : variance > 0 ? styles.pos : styles.neg
              }
            >
              {formatNaira(variance)}
            </strong>
          </div>

          <div className={styles.field} style={{ marginTop: 16 }}>
            <label className={styles.label}>Notes (optional)</label>
            <textarea
              className={styles.textarea}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>

          <div className={styles.actions}>
            <button type="button" className={styles.secondaryBtn} onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className={styles.primaryBtn} disabled={saving}>
              {saving ? "Closing…" : "Close shift"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function ReviewShiftModal({
  shiftId,
  shiftNumber,
  expected,
  actual,
  variance,
  onClose,
  onSaved,
}: {
  shiftId: string;
  shiftNumber: string;
  expected: number;
  actual: number;
  variance: number;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [action, setAction] = useState<"approve" | "reject">("approve");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    const res = await fetch(`/api/shifts/${shiftId}/review`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, notes: notes || undefined }),
    });
    const json = await res.json();
    setSaving(false);
    if (!res.ok) {
      setError(json?.error?.message || "Failed");
      return;
    }
    onSaved();
  }

  return (
    <div
      onClick={(e) => e.target === e.currentTarget && onClose()}
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(16,24,40,0.5)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 100,
        padding: 16,
      }}
    >
      <div
        style={{
          background: "white",
          borderRadius: 16,
          padding: 24,
          width: "100%",
          maxWidth: 480,
          boxShadow: "0 20px 40px rgba(16,24,40,0.2)",
        }}
      >
        <h2 style={{ fontSize: 18, fontWeight: 600, margin: "0 0 20px 0" }}>
          Review shift {shiftNumber}
        </h2>

        {error && <div className={styles.error}>{error}</div>}

        <div className={styles.kpis} style={{ marginBottom: 16 }}>
          <div className={styles.kpi}>
            <div className={styles.kpiLabel}>Expected</div>
            <div className={styles.kpiValue} style={{ fontSize: 16 }}>
              {formatNaira(expected)}
            </div>
          </div>
          <div className={styles.kpi}>
            <div className={styles.kpiLabel}>Actual</div>
            <div className={styles.kpiValue} style={{ fontSize: 16 }}>
              {formatNaira(actual)}
            </div>
          </div>
          <div className={styles.kpi}>
            <div className={styles.kpiLabel}>Variance</div>
            <div
              className={`${styles.kpiValue} ${
                Math.abs(variance) < 0.01 ? "" : variance > 0 ? styles.pos : styles.neg
              }`}
              style={{ fontSize: 16 }}
            >
              {formatNaira(variance)}
            </div>
          </div>
        </div>

        <form onSubmit={submit}>
          <div className={styles.field}>
            <label className={styles.label}>Action</label>
            <select
              className={styles.input}
              value={action}
              onChange={(e) => setAction(e.target.value as "approve" | "reject")}
            >
              <option value="approve">Approve closure</option>
              <option value="reject">Reject closure</option>
            </select>
          </div>
          <div className={styles.field}>
            <label className={styles.label}>
              Notes {action === "reject" && "(required)"}
            </label>
            <textarea
              className={styles.textarea}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>

          <div className={styles.actions}>
            <button type="button" className={styles.secondaryBtn} onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className={styles.primaryBtn} disabled={saving}>
              {saving ? "Saving…" : "Submit review"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
