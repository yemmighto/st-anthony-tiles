"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import styles from "./pos.module.css";
import { formatNaira } from "@/lib/utils";
import { formatStock } from "@/lib/stock-format";

type Location = { id: string; name: string; code: string };
type User = { name: string; email: string };

type SearchResult = {
  id: string;
  sku: string;
  colour: string | null;
  size: string | null;
  design: string | null;
  baseUnit: string;
  piecesPerCarton: number | null;
  imageUrl: string | null;
  retailPrice: number | null;
  wholesalePrice: number | null;
  minPrice: number | null;
  product: { name: string };
  stock: { onHand: number; reserved: number; available: number };
};

type CartLine = {
  variantId: string;
  sku: string;
  productName: string;
  variantLabel: string;
  baseUnit: string;
  piecesPerCarton: number | null;
  // Legacy variants (piecesPerCarton === null): unit price × qty (base units)
  unitPrice: number;
  quantity: number;
  // Piece-tracked variants (piecesPerCarton !== null): cartons + pieces
  cartons: number;
  pieces: number;
  cartonPrice: number;
  piecePrice: number;
  // Stock in the appropriate unit (base units for legacy, pieces for piece-tracked)
  stockAvailable: number;
  remark: string;
};

type PaymentLine = {
  id: string;
  method: "cash" | "transfer" | "pos";
  amount: string;
  reference: string;
};

async function safeFetchJson<T = unknown>(
  url: string,
  init?: RequestInit
): Promise<{ ok: boolean; data?: T; error?: string }> {
  try {
    const res = await fetch(url, init);
    if (!res.ok) {
      let msg = `Request failed (${res.status})`;
      try {
        const errJson = await res.json();
        msg = errJson?.error?.message || msg;
      } catch {
        // ignore parse errors
      }
      return { ok: false, error: msg };
    }
    const json = await res.json();
    return { ok: true, data: json.data as T };
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Network error";
    console.warn("[pos] fetch failed:", url, msg);
    return { ok: false, error: msg };
  }
}

function genIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export default function PosClient({
  user,
  locations,
  canDiscount,
  remarkPresets,
}: {
  user: User;
  locations: Location[];
  canDiscount: boolean;
  remarkPresets: string[];
}) {
  const router = useRouter();

  const [locationId, setLocationId] = useState(locations[0]?.id ?? "");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [cart, setCart] = useState<CartLine[]>([]);

  const [payOpen, setPayOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // ── Shift ─────────────────────────────────────────
  const [shift, setShift] = useState<{ id: string; shiftNumber: string; openingCash: number } | null>(null);
  const [shiftLoaded, setShiftLoaded] = useState(false);
  const [shiftLoadError, setShiftLoadError] = useState<string | null>(null);
  const [openShiftOpen, setOpenShiftOpen] = useState(false);
  const [closeShiftOpen, setCloseShiftOpen] = useState(false);

  const searchRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    searchRef.current?.focus();
  }, []);

  // Load current shift on mount
  useEffect(() => {
    (async () => {
      const result = await safeFetchJson<{
        shift: { id: string; shiftNumber: string; openingCash: number } | null;
      }>("/api/shifts/current");
      if (result.ok) {
        setShift(result.data?.shift ?? null);
        setShiftLoadError(null);
      } else {
        setShiftLoadError(result.error ?? "Failed to load shift");
      }
      setShiftLoaded(true);
    })();
  }, []);

  // Reset cart when branch changes
  useEffect(() => {
    setCart([]);
    setQuery("");
    setResults([]);
  }, [locationId]);

  // Debounced fetch — browse all when query is blank, filter when typed
  useEffect(() => {
    if (!locationId) return;
    setSearching(true);
    const t = setTimeout(async () => {
      try {
        const q = query.trim();
        const url = q
          ? `/api/pos/search?locationId=${locationId}&q=${encodeURIComponent(q)}`
          : `/api/pos/search?locationId=${locationId}`;
        const result = await safeFetchJson<SearchResult[]>(url);
        if (result.ok) {
          setResults(result.data || []);
        } else {
          console.warn("[pos] search failed:", result.error);
          setResults([]);
        }
      } finally {
        setSearching(false);
      }
    }, query.trim() ? 180 : 0); // instant on empty (browse), debounced on search
    return () => clearTimeout(t);
  }, [query, locationId]);

  function reloadShift() {
    return (async () => {
      const result = await safeFetchJson<{
        shift: { id: string; shiftNumber: string; openingCash: number } | null;
      }>("/api/shifts/current");
      if (result.ok) {
        setShift(result.data?.shift ?? null);
        setShiftLoadError(null);
      } else {
        setShiftLoadError(result.error ?? "Failed to reload shift");
      }
    })();
  }

  function addToCart(r: SearchResult) {
    if (r.stock.available <= 0) return;
    setCart((c) => {
      const existing = c.find((l) => l.variantId === r.id);
      if (existing) {
        if (existing.piecesPerCarton != null) {
          const nextCartons = existing.cartons + 1;
          if (nextCartons * existing.piecesPerCarton + existing.pieces > existing.stockAvailable) return c;
          return c.map((l) =>
            l.variantId === r.id ? { ...l, cartons: nextCartons } : l
          );
        }
        if (existing.quantity + 1 > Math.floor(existing.stockAvailable)) return c;
        return c.map((l) =>
          l.variantId === r.id ? { ...l, quantity: l.quantity + 1 } : l
        );
      }
      const variantLabel = [r.colour, r.size, r.design].filter(Boolean).join(" · ");
      return [
        ...c,
        {
          variantId: r.id,
          sku: r.sku,
          productName: r.product.name,
          variantLabel,
          baseUnit: r.baseUnit,
          piecesPerCarton: r.piecesPerCarton,
          unitPrice: r.retailPrice ?? 0,
          quantity: r.piecesPerCarton == null ? 1 : 0,
          cartons: r.piecesPerCarton != null ? 1 : 0,
          pieces: 0,
          cartonPrice: r.retailPrice ?? 0,
          piecePrice: r.piecesPerCarton != null
            ? Math.ceil((r.retailPrice ?? 0) / r.piecesPerCarton / 10) * 10
            : 0,
          stockAvailable: Math.floor(r.stock.available),
          remark: "",
        },
      ];
    });
    searchRef.current?.focus();
  }

  function updateQty(variantId: string, qty: number) {
    setCart((c) =>
      c.map((l) => {
        if (l.variantId !== variantId) return l;
        const max = Math.floor(l.stockAvailable);
        const clamped = Math.max(1, Math.min(qty, max));
        return { ...l, quantity: clamped };
      })
    );
  }

  function updateCartons(variantId: string, cartons: number) {
    setCart((c) =>
      c.map((l) => {
        if (l.variantId !== variantId || l.piecesPerCarton == null) return l;
        const ppc = l.piecesPerCarton;
        const maxCartons = Math.floor(l.stockAvailable / ppc);
        const clamped = Math.max(0, Math.min(Math.floor(cartons), maxCartons));
        const remaining = l.stockAvailable - clamped * ppc;
        const maxPieces = Math.min(ppc - 1, remaining);
        const pieces = Math.min(l.pieces, maxPieces);
        return { ...l, cartons: clamped, pieces };
      })
    );
  }

  function updatePieces(variantId: string, pieces: number) {
    setCart((c) =>
      c.map((l) => {
        if (l.variantId !== variantId || l.piecesPerCarton == null) return l;
        const ppc = l.piecesPerCarton;
        const remaining = l.stockAvailable - l.cartons * ppc;
        const maxPieces = Math.min(ppc - 1, remaining);
        const clamped = Math.max(0, Math.min(Math.floor(pieces), maxPieces));
        return { ...l, pieces: clamped };
      })
    );
  }

  function updateCartonPrice(variantId: string, price: number) {
    setCart((c) =>
      c.map((l) => {
        if (l.variantId !== variantId || l.piecesPerCarton == null) return l;
        const cartonPrice = Math.max(0, price);
        const autoPiecePrice = Math.ceil(cartonPrice / l.piecesPerCarton / 10) * 10;
        return { ...l, cartonPrice, piecePrice: autoPiecePrice };
      })
    );
  }

  function updatePiecePrice(variantId: string, price: number) {
    setCart((c) =>
      c.map((l) => {
        if (l.variantId !== variantId) return l;
        return { ...l, piecePrice: Math.max(0, price) };
      })
    );
  }

  function updateUnitPrice(variantId: string, price: number) {
    setCart((c) =>
      c.map((l) => {
        if (l.variantId !== variantId) return l;
        return { ...l, unitPrice: Math.max(0, price) };
      })
    );
  }



  function removeLine(variantId: string) {
    setCart((c) => c.filter((l) => l.variantId !== variantId));
  }

  function updateRemark(variantId: string, remark: string) {
    setCart((c) =>
      c.map((l) => (l.variantId === variantId ? { ...l, remark } : l))
    );
  }

  const totals = useMemo(() => {
    const subtotal = cart.reduce((s, l) => {
      if (l.piecesPerCarton != null) {
        return s + l.cartons * l.cartonPrice + l.pieces * l.piecePrice;
      }
      return s + l.unitPrice * l.quantity;
    }, 0);
    return {
      subtotal: Math.round(subtotal * 100) / 100,
      total: Math.round(subtotal * 100) / 100,
      itemCount: cart.reduce((s, l) => {
        if (l.piecesPerCarton != null) return s + l.cartons + l.pieces;
        return s + l.quantity;
      }, 0),
    };
  }, [cart]);

  return (
    <div className={styles.shell}>
      {/* Topbar */}
      <div className={styles.topbar}>
        <div className={styles.topbarLeft}>
          <Link href="/dashboard" className={styles.backBtn}>← Dashboard</Link>
          <div className={styles.brand}>POS</div>
        </div>

        <div className={styles.topbarRight}>
          {shiftLoaded && shiftLoadError && (
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <span
                style={{
                  background: "rgba(239, 68, 68, 0.2)",
                  padding: "4px 10px",
                  borderRadius: 8,
                  fontSize: 12,
                }}
                title={shiftLoadError}
              >
                ⚠ Shift status unavailable
              </span>
              <button
                onClick={() => reloadShift()}
                style={{
                  background: "rgba(255,255,255,0.08)",
                  color: "white",
                  border: "1px solid rgba(255,255,255,0.35)",
                  padding: "5px 10px",
                  borderRadius: 8,
                  fontSize: 12,
                  fontWeight: 500,
                  cursor: "pointer",
                }}
              >
                Retry
              </button>
            </div>
          )}
          {shiftLoaded && !shiftLoadError && (
            shift ? (
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <span
                  style={{
                    background: "rgba(255,255,255,0.14)",
                    padding: "4px 10px",
                    borderRadius: 8,
                    fontSize: 12,
                  }}
                  title={`Open since opening cash ${shift.openingCash}`}
                >
                  Shift {shift.shiftNumber}
                </span>
                <button
                  onClick={() => setCloseShiftOpen(true)}
                  style={{
                    background: "rgba(255,255,255,0.08)",
                    color: "white",
                    border: "1px solid rgba(255,255,255,0.35)",
                    padding: "5px 10px",
                    borderRadius: 8,
                    fontSize: 12,
                    fontWeight: 500,
                    cursor: "pointer",
                  }}
                >
                  Close shift
                </button>
              </div>
            ) : (
              <button
                onClick={() => setOpenShiftOpen(true)}
                style={{
                  background: "#C9772B",
                  color: "white",
                  border: "none",
                  padding: "6px 12px",
                  borderRadius: 8,
                  fontSize: 12,
                  fontWeight: 500,
                  cursor: "pointer",
                }}
              >
                Open shift
              </button>
            )
          )}

          <select
            className={styles.branchSelect}
            value={locationId}
            onChange={(e) => setLocationId(e.target.value)}
          >
            {locations.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name} ({l.code})
              </option>
            ))}
          </select>
          <span className={styles.userMeta}>{user.name}</span>
        </div>
      </div>

      <div className={styles.main}>
        {/* Left: search + results */}
        <div className={styles.leftPane}>
          <div className={styles.searchWrap}>
            <input
              ref={searchRef}
              className={styles.searchInput}
              placeholder="Search product name or SKU… (leave blank to browse all products)"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>

          <div className={styles.results}>
            {searching && results.length === 0 && (
              <div className={styles.emptyState}>Loading products…</div>
            )}

            {!searching && results.length === 0 && !query.trim() && (
              <div className={styles.emptyState}>
                No active products at this branch yet.
              </div>
            )}

            {!searching && results.length === 0 && query.trim() && (
              <div className={styles.emptyState}>
                No products match &quot;{query.trim()}&quot;.
              </div>
            )}

            {results.length > 0 && (
              <>
                <div className={styles.resultCount}>
                  {query.trim() ? (
                    <>
                      {results.length} match{results.length === 1 ? "" : "es"} for &quot;{query.trim()}&quot;
                    </>
                  ) : (
                    <>
                      {results.length} product{results.length === 1 ? "" : "s"} — click to add
                    </>
                  )}
                </div>
                <div className={styles.resultGrid}>
                  {results.map((r) => {
                    const out = r.stock.available <= 0;
                    const low = !out && r.stock.available <= 5;
                    const label = [r.colour, r.size].filter(Boolean).join(" · ");
                    return (
                      <div
                        key={r.id}
                        className={styles.result}
                        data-out={out}
                        onClick={() => !out && addToCart(r)}
                      >
                        <div className={styles.resultImage}>
                          {r.imageUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={r.imageUrl} alt={r.product.name} />
                          ) : (
                            <span className={styles.resultImageEmpty}>No image</span>
                          )}
                          {out && (
                            <span className={styles.resultOutBadge}>Out of stock</span>
                          )}
                        </div>
                        <div className={styles.resultBody}>
                          <div className={styles.resultName}>{r.product.name}</div>
                          <div className={styles.resultSku}>{r.sku}</div>
                          {label && <div className={styles.resultMeta}>{label}</div>}
                          <div className={styles.resultFooter}>
                            <div className={styles.resultPrice}>
                              {formatNaira(r.retailPrice ?? 0)}
                            </div>
                            <div
                              className={`${styles.resultStock} ${
                                out ? styles.resultStockOut : low ? styles.resultStockLow : ""
                              }`}
                            >
                              {out
                                ? "0 avail"
                                : formatStock(r.stock.available, r.piecesPerCarton, r.baseUnit)}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        </div>

        {/* Right: cart */}
        <div className={styles.rightPane}>
          <div className={styles.cartHeader}>
            <h2 className={styles.cartTitle}>Cart</h2>
            <span className={styles.cartCount}>
              {cart.length} line{cart.length === 1 ? "" : "s"} · {totals.itemCount} item
              {totals.itemCount === 1 ? "" : "s"}
            </span>
          </div>

          <div className={styles.cartLines}>
            {cart.length === 0 && (
              <div className={styles.emptyState}>Cart is empty.</div>
            )}
            {cart.map((l) => (
              <div key={l.variantId} className={styles.cartLine}>
                <div className={styles.cartLineTop}>
                  <div>
                    <div className={styles.cartLineName}>{l.productName}</div>
                    <div className={styles.cartLineSku}>
                      {l.sku}
                      {l.variantLabel ? ` · ${l.variantLabel}` : ""}
                    </div>
                  </div>
                  <button
                    className={styles.removeBtn}
                    onClick={() => removeLine(l.variantId)}
                    title="Remove line"
                  >
                    ×
                  </button>
                </div>

                {l.piecesPerCarton == null ? (
                  /* LEGACY: single qty counter */
                  <div className={styles.cartLineControls}>
                    <button
                      className={styles.qtyBtn}
                      onClick={() => updateQty(l.variantId, l.quantity - 1)}
                      disabled={l.quantity <= 1}
                    >
                      −
                    </button>
                    <input
                      className={styles.qtyInput}
                      type="number"
                      min="1"
                      max={Math.floor(l.stockAvailable)}
                      value={l.quantity}
                      onChange={(e) =>
                        updateQty(l.variantId, Number(e.target.value) || 1)
                      }
                    />
                    <button
                      className={styles.qtyBtn}
                      onClick={() => updateQty(l.variantId, l.quantity + 1)}
                      disabled={l.quantity >= Math.floor(l.stockAvailable)}
                    >
                      +
                    </button>
                    <span className={styles.unit}>{l.baseUnit}</span>
                    <span className={styles.lineTotal}>
                      {formatNaira(l.unitPrice * l.quantity)}
                    </span>
                  </div>
                ) : (
                  /* PIECE-TRACKED: dual counters */
                  <div className={styles.cartLineControls} style={{ flexWrap: "wrap", gap: 4 }}>
                    <span style={{ fontSize: 11, color: "var(--color-text-muted)", minWidth: 46 }}>Cartons</span>
                    <button
                      className={styles.qtyBtn}
                      onClick={() => updateCartons(l.variantId, l.cartons - 1)}
                      disabled={l.cartons <= 0}
                    >
                      −
                    </button>
                    <input
                      className={styles.qtyInput}
                      type="number"
                      min="0"
                      max={Math.floor(l.stockAvailable / l.piecesPerCarton)}
                      value={l.cartons}
                      onChange={(e) =>
                        updateCartons(l.variantId, Number(e.target.value) || 0)
                      }
                    />
                    <button
                      className={styles.qtyBtn}
                      onClick={() => updateCartons(l.variantId, l.cartons + 1)}
                      disabled={
                        (l.cartons + 1) * l.piecesPerCarton + l.pieces > l.stockAvailable
                      }
                    >
                      +
                    </button>

                    <span style={{ fontSize: 11, color: "var(--color-text-muted)", minWidth: 42, marginLeft: 6 }}>Pieces</span>
                    <button
                      className={styles.qtyBtn}
                      onClick={() => updatePieces(l.variantId, l.pieces - 1)}
                      disabled={l.pieces <= 0}
                    >
                      −
                    </button>
                    <input
                      className={styles.qtyInput}
                      type="number"
                      min="0"
                      max={Math.min(l.piecesPerCarton - 1, l.stockAvailable - l.cartons * l.piecesPerCarton)}
                      value={l.pieces}
                      onChange={(e) =>
                        updatePieces(l.variantId, Number(e.target.value) || 0)
                      }
                    />
                    <button
                      className={styles.qtyBtn}
                      onClick={() => updatePieces(l.variantId, l.pieces + 1)}
                      disabled={
                        l.pieces >= Math.min(l.piecesPerCarton - 1, l.stockAvailable - l.cartons * l.piecesPerCarton)
                      }
                    >
                      +
                    </button>
                    <span className={styles.lineTotal} style={{ marginLeft: 6 }}>
                      {formatNaira(l.cartons * l.cartonPrice + l.pieces * l.piecePrice)}
                    </span>
                  </div>
                )}

                {l.piecesPerCarton != null && (
                  <div style={{ fontSize: 11, color: "var(--color-text-muted)", marginTop: 2 }}>
                    Available: {formatStock(l.stockAvailable, l.piecesPerCarton, "carton")}
                  </div>
                )}

                {l.piecesPerCarton != null && (
                  <div
                    style={{
                      fontSize: 11,
                      color: "var(--color-text-muted)",
                      marginTop: 2,
                      marginBottom: 2,
                    }}
                  >
                    Available: {formatStock(l.stockAvailable, l.piecesPerCarton, "carton")}
                  </div>
                )}

                {l.piecesPerCarton == null ? (
                  <div className={styles.priceEdit}>
                    <span className={styles.priceLabel}>Unit price ₦</span>
                    <input
                      className={styles.priceInput}
                      type="number"
                      step="0.01"
                      min="0"
                      value={l.unitPrice}
                      onChange={(e) =>
                        updateUnitPrice(l.variantId, Number(e.target.value) || 0)
                      }
                    />
                  </div>
                ) : (
                  <>
                    <div className={styles.priceEdit}>
                      <span className={styles.priceLabel}>Carton price ₦</span>
                      <input
                        className={styles.priceInput}
                        type="number"
                        step="0.01"
                        min="0"
                        value={l.cartonPrice}
                        onChange={(e) =>
                          updateCartonPrice(l.variantId, Number(e.target.value) || 0)
                        }
                      />
                    </div>
                    <div className={styles.priceEdit}>
                      <span className={styles.priceLabel}>
                        Piece price ₦ ({l.piecesPerCarton} pcs/ctn)
                      </span>
                      <input
                        className={styles.priceInput}
                        type="number"
                        step="0.01"
                        min="0"
                        value={l.piecePrice}
                        onChange={(e) =>
                          updatePiecePrice(l.variantId, Number(e.target.value) || 0)
                        }
                      />
                    </div>
                  </>
                )}

                <div className={styles.priceEdit}>
                  <span className={styles.priceLabel}>Remark</span>
                  <select
                    className={styles.priceInput}
                    value={l.remark}
                    onChange={(e) => updateRemark(l.variantId, e.target.value)}
                    style={{ minWidth: 100 }}
                  >
                    <option value="">— none —</option>
                    {remarkPresets.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            ))}
          </div>

          <div className={styles.cartTotals}>
            <div className={styles.totalRow}>
              <span>Subtotal</span>
              <strong>{formatNaira(totals.subtotal)}</strong>
            </div>
            <div className={`${styles.totalRow} ${styles.totalGrand}`}>
              <span>Total</span>
              <strong>{formatNaira(totals.total)}</strong>
            </div>

            <button
              className={styles.payBtn}
              disabled={cart.length === 0}
              onClick={() => {
                setError(null);
                setPayOpen(true);
              }}
            >
              Complete sale
            </button>
          </div>
        </div>
      </div>

      {openShiftOpen && (
        <OpenShiftModal
          locations={locations}
          initialLocationId={locationId}
          onClose={() => setOpenShiftOpen(false)}
          onSaved={async () => {
            setOpenShiftOpen(false);
            await reloadShift();
          }}
        />
      )}

      {closeShiftOpen && shift && (
        <CloseShiftModal
          shiftId={shift.id}
          shiftNumber={shift.shiftNumber}
          onClose={() => setCloseShiftOpen(false)}
          onSaved={async () => {
            setCloseShiftOpen(false);
            setShift(null);
          }}
        />
      )}

      {payOpen && (
        <PaymentModal
          total={totals.total}
          onClose={() => setPayOpen(false)}
          onSubmit={async (payments, notes, customerId) => {
            setError(null);
            setSubmitting(true);

            const payload = {
              idempotencyKey: genIdempotencyKey(),
              locationId,
              customerId: customerId || null,
              notes: notes || undefined,
              items: cart.map((l) => ({
                variantId: l.variantId,
                quantity:
                  l.piecesPerCarton != null
                    ? l.cartons * l.piecesPerCarton + l.pieces
                    : l.quantity,
                unitPrice:
                  l.piecesPerCarton != null ? l.cartonPrice : l.unitPrice,
                soldCartons: l.piecesPerCarton != null ? l.cartons : null,
                soldPieces: l.piecesPerCarton != null ? l.pieces : null,
                piecesPerCartonSnap: l.piecesPerCarton,
                piecePrice: l.piecesPerCarton != null ? l.piecePrice : null,
                remark: l.remark || undefined,
              })),
              payments: payments.map((p) => ({
                method: p.method,
                amount: Number(p.amount),
                reference: p.reference || undefined,
              })),
            };

            try {
              const res = await fetch("/api/sales", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload),
              });
              const json = await res.json();
              if (!res.ok) {
                setError(json?.error?.message || "Failed to complete sale");
                setSubmitting(false);
                return;
              }
              router.push(`/sales/${json.data.saleId}/receipt`);
            } catch {
              setError("Network error. Try again.");
              setSubmitting(false);
            }
          }}
          submitting={submitting}
          error={error}
        />
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────
// Payment modal
// ─────────────────────────────────────────────────
function PaymentModal({
  total,
  onClose,
  onSubmit,
  submitting,
  error,
}: {
  total: number;
  onClose: () => void;
  onSubmit: (
    payments: PaymentLine[],
    notes: string,
    customerId: string | null
  ) => void;
  submitting: boolean;
  error: string | null;
}) {
  const [payments, setPayments] = useState<PaymentLine[]>([
    { id: "p1", method: "cash", amount: String(total), reference: "" },
  ]);
  const [notes, setNotes] = useState("");

  const [customerId, setCustomerId] = useState<string | null>(null);
  const [customerQuery, setCustomerQuery] = useState("");
  const [customers, setCustomers] = useState<
    {
      id: string;
      name: string;
      phone: string | null;
      currentDebt: number;
      creditLimit: number | null;
    }[]
  >([]);

  const paid = payments.reduce((s, p) => s + (Number(p.amount) || 0), 0);
  const balance = Math.round((total - paid) * 100) / 100;
  const needsCredit = balance > 0.001;

  useEffect(() => {
    const t = setTimeout(async () => {
      const result = await safeFetchJson<
        Array<{
          id: string;
          name: string;
          phone: string | null;
          currentDebt: number;
          creditLimit: number | null;
        }>
      >(`/api/customers?q=${encodeURIComponent(customerQuery)}`);
      if (result.ok) {
        setCustomers(result.data || []);
      } else {
        setCustomers([]);
      }
    }, 180);
    return () => clearTimeout(t);
  }, [customerQuery]);

  const selectedCustomer = customers.find((c) => c.id === customerId);
  const willExceedLimit =
    needsCredit &&
    selectedCustomer?.creditLimit != null &&
    selectedCustomer.currentDebt + balance > selectedCustomer.creditLimit;

  function update(id: string, patch: Partial<PaymentLine>) {
    setPayments((ps) => ps.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  }

  function add() {
    setPayments((ps) => [
      ...ps,
      { id: `p${Date.now()}`, method: "transfer", amount: "", reference: "" },
    ]);
  }

  function remove(id: string) {
    setPayments((ps) => ps.filter((p) => p.id !== id));
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (needsCredit && !customerId) return;
    const clean = payments
      .filter((p) => Number(p.amount) > 0)
      .map((p) => ({ ...p, amount: String(Number(p.amount)) }));
    if (clean.length === 0 && !needsCredit) return;
    onSubmit(clean, notes, customerId);
  }

  return (
    <div
      className={styles.overlay}
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className={styles.payModal}>
        <div className={styles.payModalHeader}>
          <h2 className={styles.payModalTitle}>Payment</h2>
          <button className={styles.removeBtn} onClick={onClose} title="Close">
            ×
          </button>
        </div>

        <form onSubmit={submit}>
          <div className={styles.payModalBody}>
            {error && <div className={styles.error}>{error}</div>}

            <div className={styles.payModalTotals}>
              <div className={styles.payModalTotalsRow}>
                <span>Total</span>
                <strong>{formatNaira(total)}</strong>
              </div>
              <div className={styles.payModalTotalsRow}>
                <span>Paid</span>
                <strong>{formatNaira(paid)}</strong>
              </div>
              <div
                className={`${styles.payModalTotalsRow} ${styles.payModalTotalsBig}`}
                style={{
                  color: balance > 0.001 ? "var(--color-danger-fg)" : "var(--color-primary)",
                }}
              >
                <span>{balance > 0.001 ? "Balance due" : "Change"}</span>
                <strong>{formatNaira(Math.abs(balance))}</strong>
              </div>
            </div>

            {payments.map((p) => (
              <div key={p.id} className={styles.paymentLine}>
                <select
                  className={styles.select}
                  value={p.method}
                  onChange={(e) =>
                    update(p.id, {
                      method: e.target.value as PaymentLine["method"],
                    })
                  }
                >
                  <option value="cash">Cash</option>
                  <option value="transfer">Bank transfer</option>
                  <option value="pos">POS terminal</option>
                </select>
                <input
                  className={styles.input}
                  type="number"
                  step="0.01"
                  min="0"
                  placeholder="Amount"
                  value={p.amount}
                  onChange={(e) => update(p.id, { amount: e.target.value })}
                />
                {payments.length > 1 && (
                  <button
                    type="button"
                    className={styles.removeBtn}
                    onClick={() => remove(p.id)}
                  >
                    ×
                  </button>
                )}
              </div>
            ))}

            <button
              type="button"
              className={styles.secondaryBtn}
              onClick={add}
              style={{ width: "100%", marginTop: 4 }}
            >
              + Add payment method
            </button>

            {needsCredit && (
              <>
                <div className={styles.notice} style={{ marginTop: 16 }}>
                  Balance of {formatNaira(balance)} will be recorded as credit. A
                  customer is required.
                </div>

                <div className={styles.field} style={{ marginTop: 12 }}>
                  <label className={styles.label}>Customer</label>
                  <input
                    className={styles.input}
                    placeholder="Search customer by name or phone…"
                    value={customerQuery}
                    onChange={(e) => setCustomerQuery(e.target.value)}
                  />
                </div>

                {customers.length > 0 && (
                  <div
                    style={{
                      maxHeight: 160,
                      overflowY: "auto",
                      border: "1px solid var(--color-border)",
                      borderRadius: 8,
                    }}
                  >
                    {customers.map((c) => {
                      const over =
                        c.creditLimit != null &&
                        c.currentDebt + balance > c.creditLimit;
                      return (
                        <div
                          key={c.id}
                          onClick={() => !over && setCustomerId(c.id)}
                          style={{
                            padding: "8px 12px",
                            fontSize: 13,
                            cursor: over ? "not-allowed" : "pointer",
                            background:
                              customerId === c.id
                                ? "var(--color-info-bg)"
                                : "transparent",
                            opacity: over ? 0.5 : 1,
                            borderBottom: "1px solid var(--color-border)",
                          }}
                        >
                          <strong>{c.name}</strong>
                          {c.phone ? ` · ${c.phone}` : ""}
                          <div style={{ fontSize: 11, color: "var(--color-text-muted)" }}>
                            Debt: {formatNaira(c.currentDebt)}
                            {c.creditLimit != null
                              ? ` / Limit: ${formatNaira(c.creditLimit)}`
                              : " · no limit"}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {selectedCustomer && (
                  <div className={styles.hint} style={{ marginTop: 6 }}>
                    Selected: <strong>{selectedCustomer.name}</strong>
                    {selectedCustomer.creditLimit != null && (
                      <>
                        {" "}
                        · new debt would be{" "}
                        {formatNaira(selectedCustomer.currentDebt + balance)}
                      </>
                    )}
                  </div>
                )}

                {willExceedLimit && (
                  <div className={styles.error} style={{ marginTop: 8 }}>
                    This sale would exceed {selectedCustomer?.name}&apos;s credit limit.
                  </div>
                )}
              </>
            )}

            <div className={styles.field} style={{ marginTop: 16 }}>
              <label className={styles.label}>Notes (optional)</label>
              <input
                className={styles.input}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g. Customer delivery on Saturday"
              />
            </div>
          </div>

          <div className={styles.payActions}>
            <button type="button" className={styles.secondaryBtn} onClick={onClose}>
              Cancel
            </button>
            <button
              type="submit"
              className={styles.primaryBtn}
              style={{ height: 40, padding: "0 20px" }}
              disabled={submitting || (needsCredit && (!customerId || willExceedLimit))}
            >
              {submitting ? "Posting…" : "Complete sale"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────
// Open shift modal
// ─────────────────────────────────────────────────
function OpenShiftModal({
  locations,
  initialLocationId,
  onClose,
  onSaved,
}: {
  locations: { id: string; name: string; code: string }[];
  initialLocationId: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [locationId, setLocationId] = useState(initialLocationId || locations[0]?.id || "");
  const [openingCash, setOpeningCash] = useState("0");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!locationId) {
      setError("Choose a branch");
      return;
    }
    const opening = Number(openingCash);
    if (!Number.isFinite(opening) || opening < 0) {
      setError("Enter opening cash");
      return;
    }

    setSaving(true);
    const res = await fetch("/api/shifts/open", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        locationId,
        openingCash: opening,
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
      className={styles.overlay}
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className={styles.payModal} style={{ maxWidth: 460 }}>
        <div className={styles.payModalHeader}>
          <h2 className={styles.payModalTitle}>Open shift</h2>
          <button className={styles.removeBtn} onClick={onClose}>
            ×
          </button>
        </div>
        <form onSubmit={submit}>
          <div className={styles.payModalBody}>
            {error && <div className={styles.error}>{error}</div>}

            <div className={styles.field}>
              <label className={styles.label}>Branch</label>
              <select
                className={styles.select}
                value={locationId}
                onChange={(e) => setLocationId(e.target.value)}
              >
                {locations.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name} ({l.code})
                  </option>
                ))}
              </select>
            </div>

            <div className={styles.field}>
              <label className={styles.label}>Opening cash in drawer (₦)</label>
              <input
                className={styles.input}
                type="number"
                step="0.01"
                min="0"
                value={openingCash}
                onChange={(e) => setOpeningCash(e.target.value)}
              />
            </div>

            <div className={styles.field}>
              <label className={styles.label}>Notes (optional)</label>
              <input
                className={styles.input}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>
          </div>

          <div className={styles.payActions}>
            <button type="button" className={styles.secondaryBtn} onClick={onClose}>
              Cancel
            </button>
            <button
              type="submit"
              className={styles.primaryBtn}
              style={{ height: 40, padding: "0 20px" }}
              disabled={saving}
            >
              {saving ? "Opening…" : "Open shift"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────
// Close shift modal
// ─────────────────────────────────────────────────
function CloseShiftModal({
  shiftId,
  shiftNumber,
  onClose,
  onSaved,
}: {
  shiftId: string;
  shiftNumber: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [expected, setExpected] = useState<number | null>(null);
  const [actualCash, setActualCash] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const result = await safeFetchJson<{
        breakdown?: { expected?: number };
      }>("/api/shifts/current");
      if (result.ok) {
        const exp = result.data?.breakdown?.expected ?? 0;
        setExpected(exp);
        setActualCash(String(exp.toFixed(2)));
      } else {
        setError("Could not load expected cash — " + (result.error ?? "unknown error"));
      }
    })();
  }, []);

  const variance =
    expected != null ? Math.round((Number(actualCash) - expected) * 100) / 100 : 0;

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
      className={styles.overlay}
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className={styles.payModal} style={{ maxWidth: 460 }}>
        <div className={styles.payModalHeader}>
          <h2 className={styles.payModalTitle}>Close shift {shiftNumber}</h2>
          <button className={styles.removeBtn} onClick={onClose}>
            ×
          </button>
        </div>
        <form onSubmit={submit}>
          <div className={styles.payModalBody}>
            {error && <div className={styles.error}>{error}</div>}

            <div className={styles.payModalTotals}>
              <div className={styles.payModalTotalsRow}>
                <span>Expected cash</span>
                <strong>{expected != null ? formatNaira(expected) : "…"}</strong>
              </div>
              <div
                className={`${styles.payModalTotalsRow} ${styles.payModalTotalsBig}`}
                style={{
                  color:
                    Math.abs(variance) < 0.01
                      ? "var(--color-primary)"
                      : variance > 0
                      ? "var(--color-success-fg)"
                      : "var(--color-danger-fg)",
                }}
              >
                <span>Variance</span>
                <strong>{formatNaira(variance)}</strong>
              </div>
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

            <div className={styles.field}>
              <label className={styles.label}>Notes (optional)</label>
              <input
                className={styles.input}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>
          </div>

          <div className={styles.payActions}>
            <button type="button" className={styles.secondaryBtn} onClick={onClose}>
              Cancel
            </button>
            <button
              type="submit"
              className={styles.primaryBtn}
              style={{ height: 40, padding: "0 20px" }}
              disabled={saving}
            >
              {saving ? "Closing…" : "Close shift"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
