"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import styles from "../supplier-returns.module.css";
import { formatNaira } from "@/lib/utils";
import { formatStock } from "@/lib/stock-format";
import { PieceCounter } from "../../inventory/piece-counter";

type ReceiptSummary = {
  id: string;
  receiptNumber: string;
  supplier: { id: string; name: string } | null;
  location: { id: string; name: string; code: string } | null;
  confirmedAt: string | null;
  totalAmount: number;
  balanceDue: number;
};

type ReceiptDetailLine = {
  id: string;
  productName: string;
  sku: string;
  baseUnit: string;
  acceptedQty: number; // pieces for piece-tracked
  unitCost: number; // per-piece for piece-tracked
  piecesPerCartonSnap: number | null;
  alreadyReturned: number;
  maxReturnable: number;
};

type ReceiptDetail = {
  id: string;
  receiptNumber: string;
  supplier: { id: string; name: string } | null;
  lines: ReceiptDetailLine[];
};

type LineState = {
  goodsReceiptLineId: string;
  productName: string;
  sku: string;
  baseUnit: string;
  piecesPerCarton: number | null;
  unitCost: number; // per-piece for piece-tracked, per-unit otherwise
  maxReturnable: number;
  quantity: string; // legacy
  cartons: number; // piece-tracked
  pieces: number;
};

export default function NewSupplierReturnClient() {
  const router = useRouter();

  const [query, setQuery] = useState("");
  const [receipts, setReceipts] = useState<ReceiptSummary[]>([]);
  const [pickingReceipt, setPickingReceipt] = useState(false);
  const [loadingReceipts, setLoadingReceipts] = useState(false);

  const [receipt, setReceipt] = useState<ReceiptDetail | null>(null);
  const [loadingReceipt, setLoadingReceipt] = useState(false);

  const [lines, setLines] = useState<LineState[]>([]);
  const [reason, setReason] = useState("");
  const [notes, setNotes] = useState("");

  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!pickingReceipt) return;
    setLoadingReceipts(true);
    const t = setTimeout(async () => {
      const res = await fetch(
        `/api/goods-receipts?q=${encodeURIComponent(query)}&status=confirmed`
      );
      const json = await res.json();
      const rows: ReceiptSummary[] = (json.data || []).slice(0, 30);
      setReceipts(rows);
      setLoadingReceipts(false);
    }, 200);
    return () => clearTimeout(t);
  }, [query, pickingReceipt]);

  async function pickReceipt(id: string) {
    setPickingReceipt(false);
    setLoadingReceipt(true);
    setReceipt(null);
    setLines([]);

    const res = await fetch(`/api/goods-receipts/${id}`);
    const json = await res.json();
    setLoadingReceipt(false);
    if (!res.ok) {
      setError(json?.error?.message || "Failed to load receipt");
      return;
    }

    const detail = json.data as {
      id: string;
      receiptNumber: string;
      supplier: { id: string; name: string } | null;
      lines: {
        id: string;
        productName: string;
        sku: string;
        baseUnit: string;
        acceptedQty: number;
        unitCost: number;
        piecesPerCartonSnap: number | null;
      }[];
    };

    const expanded: ReceiptDetail = {
      id: detail.id,
      receiptNumber: detail.receiptNumber,
      supplier: detail.supplier,
      lines: detail.lines.map((l) => ({
        id: l.id,
        productName: l.productName,
        sku: l.sku,
        baseUnit: l.baseUnit,
        acceptedQty: l.acceptedQty,
        unitCost: l.unitCost,
        piecesPerCartonSnap: l.piecesPerCartonSnap ?? null,
        alreadyReturned: 0,
        maxReturnable: l.acceptedQty,
      })),
    };
    setReceipt(expanded);
    setLines(
      expanded.lines.map((l) => ({
        goodsReceiptLineId: l.id,
        productName: l.productName,
        sku: l.sku,
        baseUnit: l.baseUnit,
        piecesPerCarton: l.piecesPerCartonSnap,
        unitCost: l.unitCost,
        maxReturnable: l.maxReturnable,
        quantity: "",
        cartons: 0,
        pieces: 0,
      }))
    );
  }

  function updateLine(idx: number, patch: Partial<LineState>) {
    setLines((ls) => ls.map((l, i) => (i === idx ? { ...l, ...patch } : l)));
  }

  function returnTotal(l: LineState): number {
    if (l.piecesPerCarton != null) {
      return l.cartons * l.piecesPerCarton + l.pieces;
    }
    return Number(l.quantity) || 0;
  }

  const selectedLines = lines.filter((l) => returnTotal(l) > 0);
  const totalCredit = selectedLines.reduce(
    (s, l) => s + returnTotal(l) * l.unitCost,
    0
  );

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!receipt) {
      setError("Pick a confirmed goods receipt first");
      return;
    }
    if (selectedLines.length === 0) {
      setError("Set quantity on at least one line");
      return;
    }
    if (reason.trim().length < 3) {
      setError("Provide a reason (at least 3 characters)");
      return;
    }
    for (const l of selectedLines) {
      const total = returnTotal(l);
      if (total > l.maxReturnable + 0.001) {
        setError(
          `Return of ${total} exceeds returnable ${l.maxReturnable} for ${l.productName}`
        );
        return;
      }
    }

    setSaving(true);
    const res = await fetch("/api/supplier-returns", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        goodsReceiptId: receipt.id,
        reason: reason.trim(),
        notes: notes.trim() || undefined,
        lines: selectedLines.map((l) => ({
          goodsReceiptLineId: l.goodsReceiptLineId,
          quantity: returnTotal(l),
        })),
      }),
    });
    const json = await res.json();
    setSaving(false);
    if (!res.ok) {
      setError(json?.error?.message || "Failed to create supplier return");
      return;
    }
    router.push(`/supplier-returns/${json.data.id}`);
    router.refresh();
  }

  return (
    <div className={styles.page} style={{ maxWidth: 960 }}>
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
            New supplier return
          </h1>
          <p className={styles.subtitle}>
            Select a confirmed goods receipt, choose the items being sent back,
            then save as draft. Stock is deducted and the payable is reduced when
            the return is completed.
          </p>
        </div>
      </div>

      {error && <div className={styles.error}>{error}</div>}

      <form onSubmit={submit}>
        <div className={styles.card}>
          <div className={styles.cardHeader}>
            <h2 className={styles.cardTitle}>Original goods receipt</h2>
            {!pickingReceipt && (
              <button
                type="button"
                className={styles.secondaryBtn}
                style={{ padding: "6px 12px", fontSize: 12 }}
                onClick={() => setPickingReceipt(true)}
              >
                {receipt ? "Change receipt" : "Find receipt"}
              </button>
            )}
          </div>

          {pickingReceipt && (
            <>
              <div className={styles.field}>
                <label className={styles.label}>
                  Search by receipt number, supplier or PO
                </label>
                <input
                  className={styles.input}
                  placeholder="e.g. GRN-000001 or Lagos Tile"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  autoFocus
                />
              </div>

              {loadingReceipts && <div className={styles.muted}>Searching…</div>}

              {!loadingReceipts && receipts.length === 0 && query && (
                <div className={styles.muted}>No matching confirmed receipts.</div>
              )}

              {receipts.length > 0 && (
                <div className={styles.picker}>
                  {receipts.map((r) => (
                    <div
                      key={r.id}
                      className={styles.pickRow}
                      onClick={() => pickReceipt(r.id)}
                    >
                      <div className={styles.pickRowTop}>
                        <div>
                          <div className={styles.pickTitle}>{r.receiptNumber}</div>
                          <div className={styles.pickMeta}>
                            {r.supplier?.name ?? "Unknown supplier"} ·{" "}
                            {r.location?.name ?? "—"}
                            {r.confirmedAt
                              ? ` · ${new Date(
                                  r.confirmedAt
                                ).toLocaleDateString("en-NG", {
                                  dateStyle: "medium",
                                })}`
                              : ""}
                          </div>
                        </div>
                        <div className={styles.pickRight}>
                          <div className={styles.pickAmount}>
                            {formatNaira(r.totalAmount)}
                          </div>
                          <div className={styles.pickSecondary}>
                            bal {formatNaira(r.balanceDue)}
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}

          {loadingReceipt && <div className={styles.muted}>Loading receipt…</div>}

          {receipt && !pickingReceipt && (
            <>
              <div style={{ fontSize: 14, fontWeight: 600 }}>
                Receipt {receipt.receiptNumber}
              </div>
              <div className={styles.muted}>
                Supplier: {receipt.supplier?.name ?? "—"}
              </div>
            </>
          )}
        </div>

        {receipt && (
          <div className={styles.card}>
            <div className={styles.cardHeader}>
              <h2 className={styles.cardTitle}>Items to return</h2>
            </div>

            {lines.map((l, i) => (
              <div key={l.goodsReceiptLineId} className={styles.line}>
                <div className={styles.lineHeader}>
                  <div>
                    <div className={styles.lineName}>{l.productName}</div>
                    <div className={styles.lineSku}>
                      {l.sku} · {l.baseUnit}
                      {l.piecesPerCarton ? ` (${l.piecesPerCarton}/ctn)` : ""}
                    </div>
                  </div>
                  <div style={{ textAlign: "right", fontSize: 12 }} className={styles.muted}>
                    Returnable: <strong>{formatStock(l.maxReturnable, l.piecesPerCarton, l.baseUnit)}</strong>
                    <br />
                    Cost: {formatNaira(l.unitCost)}
                    {l.piecesPerCarton ? " /pc" : ` /${l.baseUnit}`}
                  </div>
                </div>

                <div className={styles.grid2}>
                  <div className={styles.field} style={{ marginBottom: 0 }}>
                    <label className={styles.label}>Return quantity</label>
                    {l.piecesPerCarton == null ? (
                      <input
                        className={styles.input}
                        type="number"
                        step="0.001"
                        min="0"
                        max={l.maxReturnable}
                        value={l.quantity}
                        onChange={(e) =>
                          updateLine(i, { quantity: e.target.value })
                        }
                        placeholder="0"
                      />
                    ) : (
                      <PieceCounter
                        cartons={l.cartons}
                        pieces={l.pieces}
                        piecesPerCarton={l.piecesPerCarton}
                        onChangeCartons={(v) => updateLine(i, { cartons: v })}
                        onChangePieces={(v) => updateLine(i, { pieces: v })}
                      />
                    )}
                  </div>
                  <div className={styles.field} style={{ marginBottom: 0 }}>
                    <label className={styles.label}>Line credit</label>
                    <input
                      className={styles.input}
                      type="text"
                      readOnly
                      value={formatNaira(returnTotal(l) * l.unitCost)}
                      style={{ background: "var(--color-surface-alt)" }}
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {receipt && (
          <div className={styles.card}>
            <div className={styles.cardHeader}>
              <h2 className={styles.cardTitle}>Reason &amp; notes</h2>
            </div>

            <div className={styles.field}>
              <label className={styles.label}>Reason *</label>
              <input
                className={styles.input}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="e.g. Wrong colour delivered, cracked tiles, over-shipment"
              />
            </div>

            <div className={styles.field}>
              <label className={styles.label}>Notes (optional)</label>
              <textarea
                className={styles.textarea}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>

            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                paddingTop: 12,
                borderTop: "1px solid var(--color-border)",
                fontSize: 15,
                fontWeight: 600,
              }}
            >
              <span>Total credit</span>
              <span style={{ fontVariantNumeric: "tabular-nums" }}>
                {formatNaira(totalCredit)}
              </span>
            </div>

            <div className={styles.notice} style={{ marginTop: 12 }}>
              On completion the credit is applied to the receipt&apos;s outstanding
              balance first. Any remaining amount is stored as a supplier credit
              note (money the supplier owes us).
            </div>
          </div>
        )}

        <div className={styles.actions}>
          <Link href="/supplier-returns" className={styles.secondaryBtn}>
            Cancel
          </Link>
          <button
            type="submit"
            className={styles.primaryBtn}
            disabled={!receipt || selectedLines.length === 0 || saving}
          >
            {saving ? "Creating…" : "Save draft return"}
          </button>
        </div>
      </form>
    </div>
  );
}
