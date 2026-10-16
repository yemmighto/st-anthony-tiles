"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import styles from "../orders.module.css";
import { formatNaira } from "@/lib/utils";

type Line = {
  id: string;
  productVariantId: string;
  sku: string;
  colour: string | null;
  size: string | null;
  baseUnit: string;
  productName: string;
  quantity: number;
  sellingUnitPrice: number;
  lineTotal: number;
  costUnitPrice: number | null;
  notes: string | null;
  purchaseLinks: {
    id: string;
    quantityLinked: number;
    costPerUnit: number;
    purchaseOrder: { id: string; orderNumber: string; supplier: { name: string } };
  }[];
};

type Order = {
  id: string;
  orderNumber: string;
  status: string;
  customer: { id: string; name: string; phone: string | null; email: string | null; address: string | null };
  destinationState: string | null;
  destinationAddress: string | null;
  expectedDeliveryDate: string | null;
  deliveredAt: string | null;
  deliveryBillingMode: "separate" | "included";
  sellingSubtotal: number;
  deliveryBilledToCustomer: number;
  invoiceTotal: number;
  supplierCostTotal: number;
  deliveryCostPaidByUs: number;
  otherExpensesTotal: number;
  grossProfit: number;
  cashIn: number;
  cashOut: number;
  notes: string | null;
  createdBy: string;
  createdAt: string;
  lines: Line[];
};

const statusClass: Record<string, string> = {
  draft: styles.badgeDraft,
  confirmed: styles.badgeConfirmed,
  ordered: styles.badgeOrdered,
  delivered: styles.badgeDelivered,
  invoiced: styles.badgeInvoiced,
  closed: styles.badgeClosed,
  cancelled: styles.badgeCancelled,
};

export default function OrderDetailClient({
  order,
  canEdit,
  canConfirm,
  canCancel,
}: {
  order: Order;
  canEdit: boolean;
  canConfirm: boolean;
  canCancel: boolean;
}) {
  const router = useRouter();
  const [addLineOpen, setAddLineOpen] = useState(false);
  const [editLine, setEditLine] = useState<Line | null>(null);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const netCash = order.cashIn - order.cashOut;

  async function doConfirm() {
    setError(null);
    setConfirming(true);
    const res = await fetch(`/api/orders/${order.id}/confirm`, { method: "POST" });
    const json = await res.json();
    setConfirming(false);
    if (!res.ok) {
      setError(json?.error?.message || "Failed to confirm");
      return;
    }
    router.refresh();
  }

  async function removeLine(lineId: string) {
    if (!confirm("Remove this line?")) return;
    const res = await fetch(`/api/orders/${order.id}/lines/${lineId}`, { method: "DELETE" });
    const json = await res.json();
    if (!res.ok) {
      alert(json?.error?.message || "Failed to remove");
      return;
    }
    router.refresh();
  }

  return (
    <div className={styles.page}>
      <div className={styles.detailHeader}>
        <div>
          <Link href="/orders" className={styles.secondaryBtn} style={{ padding: "4px 10px", fontSize: 12 }}>
            ← Back
          </Link>
          <h1 className={styles.title} style={{ marginTop: 12 }}>
            {order.orderNumber}{" "}
            <span className={`${styles.badge} ${statusClass[order.status] || styles.badgeDraft}`} style={{ marginLeft: 8, verticalAlign: "middle" }}>
              {order.status}
            </span>
          </h1>
          <p className={styles.subtitle}>
            {order.customer.name}
            {order.destinationState ? ` · ${order.destinationState}` : ""}
            {" · "}Created by {order.createdBy} on{" "}
            {new Date(order.createdAt).toLocaleDateString("en-NG", { dateStyle: "medium" })}
          </p>
        </div>
        <div className={styles.actions}>
          {canConfirm && (
            <button className={styles.primaryBtn} onClick={doConfirm} disabled={confirming}>
              {confirming ? "Confirming…" : "Confirm order"}
            </button>
          )}
          {canCancel && (
            <button className={styles.secondaryBtn} onClick={() => setCancelOpen(true)}>
              Cancel order
            </button>
          )}
        </div>
      </div>

      {error && <div className={styles.error}>{error}</div>}

      {/* KPIs */}
      <div className={styles.card}>
        <div className={styles.kpis}>
          <div className={styles.kpi}>
            <div className={styles.kpiLabel}>Invoice total</div>
            <div className={styles.kpiValue}>{formatNaira(order.invoiceTotal)}</div>
          </div>
          <div className={styles.kpi}>
            <div className={styles.kpiLabel}>Supplier cost</div>
            <div className={styles.kpiValue}>{formatNaira(order.supplierCostTotal)}</div>
          </div>
          <div className={styles.kpi}>
            <div className={styles.kpiLabel}>Gross profit</div>
            <div className={`${styles.kpiValue} ${order.grossProfit > 0 ? styles.profitGreen : ""}`}>
              {formatNaira(order.grossProfit)}
            </div>
          </div>
          <div className={styles.kpi}>
            <div className={styles.kpiLabel}>Net cash</div>
            <div className={`${styles.kpiValue} ${netCash < 0 ? styles.debtRed : styles.profitGreen}`}>
              {formatNaira(netCash)}
            </div>
          </div>
        </div>
      </div>

      {/* Customer + destination */}
      <div className={styles.card}>
        <div className={styles.cardHeader}>
          <h2 className={styles.cardTitle}>Customer & destination</h2>
        </div>
        <div className={styles.grid2}>
          <div>
            <div className={styles.kpiLabel}>Customer</div>
            <div style={{ fontWeight: 500 }}>{order.customer.name}</div>
            {order.customer.phone && <div className={styles.muted}>{order.customer.phone}</div>}
            {order.customer.email && <div className={styles.muted}>{order.customer.email}</div>}
          </div>
          <div>
            <div className={styles.kpiLabel}>Destination</div>
            <div>{order.destinationState || "—"}</div>
            {order.destinationAddress && <div className={styles.muted}>{order.destinationAddress}</div>}
          </div>
          <div>
            <div className={styles.kpiLabel}>Delivery billing</div>
            <div>
              {order.deliveryBillingMode === "separate"
                ? "Separate line on invoice"
                : "Included in product prices"}
            </div>
          </div>
          <div>
            <div className={styles.kpiLabel}>Expected delivery</div>
            <div>
              {order.expectedDeliveryDate
                ? new Date(order.expectedDeliveryDate).toLocaleDateString("en-NG", { dateStyle: "medium" })
                : "—"}
            </div>
          </div>
        </div>
        {order.notes && (
          <div style={{ marginTop: 16, paddingTop: 16, borderTop: "1px solid var(--color-border)" }}>
            <div className={styles.kpiLabel}>Notes</div>
            <div style={{ whiteSpace: "pre-wrap" }}>{order.notes}</div>
          </div>
        )}
      </div>

      {/* Lines */}
      <div className={styles.card}>
        <div className={styles.cardHeader}>
          <h2 className={styles.cardTitle}>Lines ({order.lines.length})</h2>
          {canEdit && (
            <button className={styles.secondaryBtn} onClick={() => setAddLineOpen(true)}>
              + Add line
            </button>
          )}
        </div>

        {order.lines.length === 0 ? (
          <div className={styles.emptyState} style={{ border: "none", background: "transparent" }}>
            No lines yet. {canEdit && "Click + Add line to start."}
          </div>
        ) : (
          <table className={styles.table} style={{ border: "none", borderRadius: 0 }}>
            <thead>
              <tr>
                <th>Product</th>
                <th className={styles.num}>Qty</th>
                <th className={styles.num}>Selling price</th>
                <th className={styles.num}>Line total</th>
                <th className={styles.num}>Cost/unit</th>
                <th className={styles.num}>Line profit</th>
                {canEdit && <th style={{ width: 90 }}></th>}
              </tr>
            </thead>
            <tbody>
              {order.lines.map((l) => {
                const lineProfit = l.costUnitPrice != null
                  ? (l.sellingUnitPrice - l.costUnitPrice) * l.quantity
                  : null;
                return (
                  <tr key={l.id}>
                    <td>
                      <div>{l.productName}</div>
                      <div className={styles.muted}>
                        <span className={styles.code}>{l.sku}</span>
                        {l.colour ? ` · ${l.colour}` : ""}
                        {l.size ? ` · ${l.size}` : ""}
                      </div>
                      {l.purchaseLinks.length > 0 && (
                        <div className={styles.muted} style={{ marginTop: 4, fontSize: 11 }}>
                          Linked: {l.purchaseLinks.map((pl) => pl.purchaseOrder.orderNumber).join(", ")}
                        </div>
                      )}
                    </td>
                    <td className={styles.num}>
                      {l.quantity} {l.baseUnit}
                    </td>
                    <td className={styles.num}>{formatNaira(l.sellingUnitPrice)}</td>
                    <td className={styles.num}>{formatNaira(l.lineTotal)}</td>
                    <td className={styles.num}>
                      {l.costUnitPrice != null ? formatNaira(l.costUnitPrice) : "—"}
                    </td>
                    <td className={`${styles.num} ${lineProfit != null && lineProfit > 0 ? styles.profitGreen : ""}`}>
                      {lineProfit != null ? formatNaira(lineProfit) : "—"}
                    </td>
                    {canEdit && (
                      <td className={styles.num}>
                        <button
                          className={styles.secondaryBtn}
                          style={{ padding: "4px 8px", fontSize: 11, marginRight: 4 }}
                          onClick={() => setEditLine(l)}
                        >
                          Edit
                        </button>
                        <button
                          className={styles.iconBtn}
                          title="Remove"
                          onClick={() => removeLine(l.id)}
                        >
                          ×
                        </button>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* Future sections placeholder */}
      <div className={styles.card}>
        <div className={styles.cardHeader}>
          <h2 className={styles.cardTitle}>Linked Purchase Orders</h2>
        </div>
        <div className={styles.muted}>
          Coming in D3 — you'll create POs to suppliers here and track their cost.
        </div>
      </div>

      <div className={styles.card}>
        <div className={styles.cardHeader}>
          <h2 className={styles.cardTitle}>Delivery</h2>
        </div>
        <div className={styles.muted}>
          Coming in D4 — record the delivery event, delivery fee, and driver.
        </div>
      </div>

      {addLineOpen && (
        <LineModal
          orderId={order.id}
          onClose={() => setAddLineOpen(false)}
          onSaved={() => {
            setAddLineOpen(false);
            router.refresh();
          }}
        />
      )}

      {editLine && (
        <LineModal
          orderId={order.id}
          line={editLine}
          onClose={() => setEditLine(null)}
          onSaved={() => {
            setEditLine(null);
            router.refresh();
          }}
        />
      )}

      {cancelOpen && (
        <CancelModal
          orderId={order.id}
          onClose={() => setCancelOpen(false)}
          onSaved={() => {
            setCancelOpen(false);
            router.refresh();
          }}
        />
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────
// Line modal (add + edit)
// ─────────────────────────────────────────────────
type Variant = {
  id: string;
  sku: string;
  colour: string | null;
  size: string | null;
  baseUnit: string;
  product: { id: string; name: string };
};

function LineModal({
  orderId,
  line,
  onClose,
  onSaved,
}: {
  orderId: string;
  line?: Line;
  onClose: () => void;
  onSaved: () => void;
}) {
  const isEdit = !!line;
  const [variantId, setVariantId] = useState(line?.productVariantId ?? "");
  const [quantity, setQuantity] = useState(line ? String(line.quantity) : "");
  const [sellingUnitPrice, setSellingUnitPrice] = useState(line ? String(line.sellingUnitPrice) : "");
  const [notes, setNotes] = useState(line?.notes ?? "");

  const [variantQuery, setVariantQuery] = useState("");
  const [variants, setVariants] = useState<Variant[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Debounced variant search
  useEffect(() => {
    if (isEdit) return;
    const t = setTimeout(() => {
      fetch(`/api/product-variants?q=${encodeURIComponent(variantQuery)}`)
        .then((r) => r.json())
        .then((j) => setVariants(j.data || []));
    }, 180);
    return () => clearTimeout(t);
  }, [variantQuery, isEdit]);

  async function searchVariants(q: string) {
    const res = await fetch(`/api/product-variants?q=${encodeURIComponent(q)}`);
    const json = await res.json();
    setVariants(json.data || []);
  }

  const selectedVariant = variants.find((v) => v.id === variantId);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!variantId) { setError("Select a product variant"); return; }
    const qty = Number(quantity);
    const price = Number(sellingUnitPrice);
    if (!Number.isFinite(qty) || qty <= 0) { setError("Quantity must be > 0"); return; }
    if (!Number.isFinite(price) || price < 0) { setError("Price must be non-negative"); return; }

    setSaving(true);

    const url = isEdit
      ? `/api/orders/${orderId}/lines/${line!.id}`
      : `/api/orders/${orderId}/lines`;
    const method = isEdit ? "PATCH" : "POST";
    const body = isEdit
      ? { quantity: qty, sellingUnitPrice: price, notes: notes || null }
      : { productVariantId: variantId, quantity: qty, sellingUnitPrice: price, notes: notes || null };

    const res = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const json = await res.json();
    setSaving(false);
    if (!res.ok) {
      setError(json?.error?.message || "Failed to save");
      return;
    }
    onSaved();
  }

  return (
    <div className={styles.overlay} onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className={styles.modal}>
        <h2 className={styles.modalTitle}>{isEdit ? "Edit line" : "Add line"}</h2>
        {error && <div className={styles.error}>{error}</div>}
        <form onSubmit={submit}>
          {!isEdit && (
            <>
              <div className={styles.field}>
                <label className={styles.label}>Find product</label>
                <input
                  className={styles.input}
                  placeholder="Search by name or SKU…"
                  value={variantQuery}
                  onChange={(e) => {
                    setVariantQuery(e.target.value);
                    searchVariants(e.target.value);
                  }}
                />
                <div className={styles.variantPick}>
                  {variants.length === 0 ? (
                    <div style={{ padding: 12, color: "var(--color-text-muted)", fontSize: 13 }}>
                      Type to search…
                    </div>
                  ) : (
                    variants.map((v) => (
                      <div
                        key={v.id}
                        className={`${styles.variantRow} ${variantId === v.id ? styles.selected : ""}`}
                        onClick={() => setVariantId(v.id)}
                      >
                        <strong>{v.product.name}</strong>
                        <span className={styles.muted} style={{ marginLeft: 8 }}>
                          <span className={styles.code}>{v.sku}</span>
                          {v.colour ? ` · ${v.colour}` : ""}
                          {v.size ? ` · ${v.size}` : ""}
                          {` · ${v.baseUnit}`}
                        </span>
                      </div>
                    ))
                  )}
                </div>
                {selectedVariant && (
                  <div className={styles.hint}>
                    Selected: <strong>{selectedVariant.product.name}</strong> — {selectedVariant.sku}
                  </div>
                )}
              </div>
            </>
          )}

          <div className={styles.grid2}>
            <div className={styles.field}>
              <label className={styles.label}>Quantity</label>
              <input
                className={styles.input}
                type="number"
                step="0.001"
                min="0"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                required
              />
            </div>
            <div className={styles.field}>
              <label className={styles.label}>Selling price per unit (₦)</label>
              <input
                className={styles.input}
                type="number"
                step="0.01"
                min="0"
                value={sellingUnitPrice}
                onChange={(e) => setSellingUnitPrice(e.target.value)}
                required
              />
            </div>
          </div>

          <div className={styles.field}>
            <label className={styles.label}>Notes (optional)</label>
            <input
              className={styles.input}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>

          <div className={styles.formActions}>
            <button type="button" className={styles.secondaryBtn} onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className={styles.primaryBtn} disabled={saving}>
              {saving ? "Saving…" : isEdit ? "Save changes" : "Add line"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────
// Cancel modal
// ─────────────────────────────────────────────────
function CancelModal({
  orderId,
  onClose,
  onSaved,
}: {
  orderId: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (reason.trim().length < 3) { setError("Reason is required"); return; }
    setSaving(true);
    const res = await fetch(`/api/orders/${orderId}/cancel`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reason: reason.trim() }),
    });
    const json = await res.json();
    setSaving(false);
    if (!res.ok) {
      setError(json?.error?.message || "Failed to cancel");
      return;
    }
    onSaved();
  }

  return (
    <div className={styles.overlay} onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className={styles.modal}>
        <h2 className={styles.modalTitle}>Cancel order</h2>
        {error && <div className={styles.error}>{error}</div>}
        <p className={styles.muted} style={{ marginBottom: 16 }}>
          This will mark the order as cancelled. If any purchase orders or payments already exist
          against it, cancellation will be refused.
        </p>
        <form onSubmit={submit}>
          <div className={styles.field}>
            <label className={styles.label}>Reason (required)</label>
            <textarea
              className={styles.textarea}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Customer cancelled the request"
              required
            />
          </div>
          <div className={styles.formActions}>
            <button type="button" className={styles.secondaryBtn} onClick={onClose}>
              Keep order
            </button>
            <button type="submit" className={styles.dangerBtn} disabled={saving}>
              {saving ? "Cancelling…" : "Cancel order"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
