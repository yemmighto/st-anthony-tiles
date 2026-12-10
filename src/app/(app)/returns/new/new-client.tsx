"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import styles from "../returns.module.css";
import { formatNaira } from "@/lib/utils";
import { formatStock } from "@/lib/stock-format";
import { PieceCounter } from "../../inventory/piece-counter";

type SaleSummary = {
  id: string;
  invoiceNumber: string;
  createdAt: string;
  customer: { id: string; name: string } | null;
  location: { id: string; name: string } | null;
  total: number;
  balanceDue: number;
  linesCount: number;
};

type SaleDetailLine = {
  id: string;
  productName: string;
  sku: string;
  baseUnit: string;
  quantity: number; // pieces for piece-tracked, base units otherwise
  unitPrice: number;
  lineTotal: number;
  piecesPerCarton: number | null;
  piecesPerCartonSnap: number | null;
  alreadyReturned: number;
  maxReturnable: number;
  effectiveUnitPrice: number; // lineTotal / quantity (server-computed)
};

type SaleDetail = {
  id: string;
  invoiceNumber: string;
  customer: { id: string; name: string } | null;
  lines: SaleDetailLine[];
};

type LineState = {
  saleLineId: string;
  productName: string;
  sku: string;
  baseUnit: string;
  piecesPerCarton: number | null;
  effectiveUnitPrice: number; // lineTotal / soldQty
  maxReturnable: number; // in pieces for piece-tracked
  // Legacy: single qty
  quantity: string;
  // Piece-tracked: cartons + pieces
  cartons: number;
  pieces: number;
  condition: "sellable" | "damaged" | "write_off";
};

export default function NewReturnClient({
  initialSaleId,
  fromOrderId,
}: {
  initialSaleId: string | null;
  fromOrderId: string | null;
} = { initialSaleId: null, fromOrderId: null }) {
  const router = useRouter();

  const [query, setQuery] = useState("");
  const [sales, setSales] = useState<SaleSummary[]>([]);
  const [pickingSale, setPickingSale] = useState(false);

  const [sale, setSale] = useState<SaleDetail | null>(null);
  const [loadingSale, setLoadingSale] = useState(false);

  const [lines, setLines] = useState<LineState[]>([]);
  const [reason, setReason] = useState("");
  const [notes, setNotes] = useState("");

  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!pickingSale) return;
    const t = setTimeout(async () => {
      const res = await fetch(`/api/sales?q=${encodeURIComponent(query)}`);
      const json = await res.json();
      const rows: SaleSummary[] = (json.data || [])
        .filter((s: { status: string }) => s.status === "finalized")
        .slice(0, 30);
      setSales(rows);
    }, 200);
    return () => clearTimeout(t);
  }, [query, pickingSale]);

  async function pickSale(id: string) {
    setPickingSale(false);
    setLoadingSale(true);
    setSale(null);
    setLines([]);

    const res = await fetch(`/api/sales/${id}`);
    const json = await res.json();
    setLoadingSale(false);
    if (!res.ok) {
      setError(json?.error?.message || "Failed to load sale");
      return;
    }

    const detail = json.data as {
      id: string;
      invoiceNumber: string;
      customer: { id: string; name: string } | null;
      lines: {
        id: string;
        productName: string;
        sku: string;
        baseUnit: string;
        quantity: number;
        unitPrice: number;
        lineTotal: number;
        piecesPerCarton: number | null;
        piecesPerCartonSnap: number | null;
        alreadyReturned: number;
      }[];
    };

    const expanded: SaleDetail = {
      id: detail.id,
      invoiceNumber: detail.invoiceNumber,
      customer: detail.customer,
      lines: detail.lines.map((l) => {
        const ppc = l.piecesPerCarton ?? l.piecesPerCartonSnap ?? null;
        const maxReturnable = Math.max(0, l.quantity - l.alreadyReturned);
        const effectiveUnitPrice =
          l.quantity > 0 ? l.lineTotal / l.quantity : l.unitPrice;
        return {
          id: l.id,
          productName: l.productName,
          sku: l.sku,
          baseUnit: l.baseUnit,
          quantity: l.quantity,
          unitPrice: l.unitPrice,
          lineTotal: l.lineTotal,
          piecesPerCarton: ppc,
          piecesPerCartonSnap: l.piecesPerCartonSnap,
          alreadyReturned: l.alreadyReturned,
          maxReturnable,
          effectiveUnitPrice,
        };
      }),
    };
    setSale(expanded);
    setLines(
      expanded.lines.map((l) => ({
        saleLineId: l.id,
        productName: l.productName,
        sku: l.sku,
        baseUnit: l.baseUnit,
        piecesPerCarton: l.piecesPerCarton,
        effectiveUnitPrice: l.effectiveUnitPrice,
        maxReturnable: l.maxReturnable,
        quantity: "",
        cartons: 0,
        pieces: 0,
        condition: "sellable",
      }))
    );
  }

  useEffect(() => {
    if (initialSaleId && !sale && !loadingSale) {
      pickSale(initialSaleId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialSaleId]);

  function updateLine(idx: number, patch: Partial<LineState>) {
    setLines((ls) => ls.map((l, i) => (i === idx ? { ...l, ...patch } : l)));
  }

  function returnTotalPieces(l: LineState): number {
    if (l.piecesPerCarton != null) {
      return l.cartons * l.piecesPerCarton + l.pieces;
    }
    return Number(l.quantity) || 0;
  }

  function lineCredit(l: LineState): number {
    return returnTotalPieces(l) * l.effectiveUnitPrice;
  }

  const selectedLines = lines.filter((l) => returnTotalPieces(l) > 0);
  const totalCredit = selectedLines.reduce((s, l) => s + lineCredit(l), 0);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!sale) {
      setError("Pick a sale first");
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
      const total = returnTotalPieces(l);
      if (total > l.maxReturnable + 0.001) {
        setError(
          `Return of ${total} exceeds returnable ${l.maxReturnable} for ${l.productName}`
        );
        return;
      }
    }

    setSaving(true);
    const res = await fetch("/api/returns", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        saleId: sale.id,
        reason: reason.trim(),
        notes: notes.trim() || undefined,
        lines: selectedLines.map((l) => ({
          saleLineId: l.saleLineId,
          quantity: returnTotalPieces(l), // always in pieces for piece-tracked
          condition: l.condition,
        })),
      }),
    });
    const json = await res.json();
    setSaving(false);
    if (!res.ok) {
      setError(json?.error?.message || "Failed to create return");
      return;
    }
    router.push(`/returns/${json.data.id}`);
    router.refresh();
  }

  return (
    <div className={styles.page} style={{ maxWidth: 960 }}>
      <div className={styles.header}>
        <div>
          <Link href="/returns" className={styles.secondaryBtn} style={{ padding: "4px 10px", fontSize: 12 }}>
            ← Back
          </Link>
          <h1 className={styles.title} style={{ marginTop: 12 }}>New return</h1>
          <p className={styles.subtitle}>
            Select the original invoice, choose items and quantities, then save as draft.
            Drafts can be reviewed and completed on the next screen.
          </p>
        </div>
      </div>

      {fromOrderId && sale && (
        <div
          style={{
            background: "var(--color-info-bg)",
            color: "var(--color-info-fg)",
            padding: 12,
            borderRadius: 8,
            marginBottom: 16,
            fontSize: 13,
          }}
        >
          Returning goods from order · invoice <strong>{sale.invoiceNumber}</strong>
          {" · "}
          <a
            href={`/orders/${fromOrderId}`}
            style={{ color: "inherit", textDecoration: "underline" }}
          >
            Back to order
          </a>
        </div>
      )}

      {error && <div className={styles.error}>{error}</div>}

      <form onSubmit={submit}>
        <div className={styles.card}>
          <div className={styles.cardHeader}>
            <h2 className={styles.cardTitle}>Original sale</h2>
            {!pickingSale && (
              <button
                type="button"
                className={styles.secondaryBtn}
                style={{ padding: "6px 12px", fontSize: 12 }}
                onClick={() => setPickingSale(true)}
              >
                {sale ? "Change sale" : "Find sale"}
              </button>
            )}
          </div>

          {pickingSale && (
            <>
              <div className={styles.field}>
                <label className={styles.label}>Search by invoice number or customer</label>
                <input
                  className={styles.input}
                  placeholder="e.g. INV-000012 or Ada"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  autoFocus
                />
              </div>

              {sales.length === 0 ? (
                <div className={styles.muted}>No matching finalized sales.</div>
              ) : (
                sales.map((s) => (
                  <div
                    key={s.id}
                    className={styles.saleCard}
                    onClick={() => pickSale(s.id)}
                  >
                    <div className={styles.saleTop}>
                      <div>
                        <div className={styles.saleInv}>{s.invoiceNumber}</div>
                        <div className={styles.saleMeta}>
                          {s.customer?.name || "Walk-in"} ·{" "}
                          {s.location?.name || "—"} ·{" "}
                          {new Date(s.createdAt).toLocaleDateString("en-NG", { dateStyle: "medium" })}
                        </div>
                      </div>
                      <div style={{ textAlign: "right" }}>
                        <div style={{ fontWeight: 600, fontVariantNumeric: "tabular-nums" }}>
                          {formatNaira(s.total)}
                        </div>
                        <div className={styles.saleMeta}>
                          {s.linesCount} line{s.linesCount === 1 ? "" : "s"} ·{" "}
                          bal {formatNaira(s.balanceDue)}
                        </div>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </>
          )}

          {loadingSale && <div className={styles.muted}>Loading sale…</div>}

          {sale && !pickingSale && (
            <>
              <div style={{ fontSize: 14, fontWeight: 600 }}>
                Invoice {sale.invoiceNumber}
              </div>
              <div className={styles.muted}>
                Customer: {sale.customer?.name || "Walk-in"}
              </div>
            </>
          )}
        </div>

        {sale && (
          <div className={styles.card}>
            <div className={styles.cardHeader}>
              <h2 className={styles.cardTitle}>Items to return</h2>
            </div>

            {lines.map((l, i) => (
              <div key={l.saleLineId} className={styles.lineRow}>
                <div className={styles.lineTop}>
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
                    Effective: {formatNaira(l.effectiveUnitPrice)}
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
                        onChange={(e) => updateLine(i, { quantity: e.target.value })}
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
                      value={formatNaira(lineCredit(l))}
                      style={{ background: "var(--color-surface-alt)" }}
                    />
                  </div>
                </div>

                <div className={styles.conditionGroup}>
                  <label className={styles.conditionOpt}>
                    <input
                      type="radio"
                      name={`cond-${i}`}
                      checked={l.condition === "sellable"}
                      onChange={() => updateLine(i, { condition: "sellable" })}
                    />
                    Sellable (restock)
                  </label>
                  <label className={styles.conditionOpt}>
                    <input
                      type="radio"
                      name={`cond-${i}`}
                      checked={l.condition === "damaged"}
                      onChange={() => updateLine(i, { condition: "damaged" })}
                    />
                    Damaged
                  </label>
                  <label className={styles.conditionOpt}>
                    <input
                      type="radio"
                      name={`cond-${i}`}
                      checked={l.condition === "write_off"}
                      onChange={() => updateLine(i, { condition: "write_off" })}
                    />
                    Write off
                  </label>
                </div>
              </div>
            ))}
          </div>
        )}

        {sale && (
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
                placeholder="e.g. Wrong colour, cracked carton, customer changed mind"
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
              On completion, the credit is applied to the source invoice first.
              Any remaining amount is stored as a customer credit note.
            </div>
          </div>
        )}

        <div className={styles.actions}>
          <Link href="/returns" className={styles.secondaryBtn}>Cancel</Link>
          <button
            type="submit"
            className={styles.primaryBtn}
            disabled={!sale || selectedLines.length === 0 || saving}
          >
            {saving ? "Creating…" : "Save draft return"}
          </button>
        </div>
      </form>
    </div>
  );
}
