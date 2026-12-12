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

type Delivery = {
  id: string;
  deliveryNumber: string;
  status: string;
  deliveredAt: string | null;
  deliveredBy: string | null;
  deliveredByPhone: string | null;
  destinationState: string | null;
  destinationAddress: string | null;
  deliveryCostPaidByUs: number;
  deliveryBilledToCustomer: number;
  deliveryPaidBy: string;
  proofNotes: string | null;
  recordedBy: string;
  createdAt: string;
};

type TripRow = {
  id: string;
  tripNumber: string;
  tripDate: string;
  status: string;
  origin: string;
  destination: string;
  truckSerialCode: string;
  driverName: string;
  customerCharge: number;
  totalTripCost: number;
  grossProfit: number;
};

type CustomerPaymentRow = {
  id: string;
  amount: number;
  method: string;
  reference: string | null;
  notes: string | null;
  receivedBy: string;
  createdAt: string;
};

type SupplierPaymentRow = {
  id: string;
  amount: number;
  method: string;
  reference: string | null;
  notes: string | null;
  paidBy: string;
  supplierName: string;
  supplierId: string;
  createdAt: string;
};

type ReturnRow = {
  id: string;
  returnNumber: string;
  status: string;
  reason: string;
  totalCredit: number;
  appliedToSale: number;
  creditedToCustomer: number;
  createdAt: string;
};

type LinkedPO = {
  id: string;
  orderNumber: string;
  status: string;
  supplier: { id: string; name: string };
  destination: { id: string; name: string } | null;
  shippingAddress: string | null;
  shippingState: string | null;
  linesCount: number;
  totalCost: number;
  receiptsCount: number;
  notes: string | null;
  createdAt: string;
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
  canClose,
  canLinkPurchase,
  purchaseOrders,
  canRecordDelivery,
  canCreateDeliveryTrip,
  deliveries,
  relatedTrips,
  canReceivePayment,
  canPaySupplier,
  canIssueInvoice,
  invoiceSaleId,
  invoiceNumber,
  canProcessReturns,
  returns,
  customerPayments,
  supplierPayments,
}: {
  order: Order;
  canEdit: boolean;
  canConfirm: boolean;
  canCancel: boolean;
  canClose: boolean;
  canLinkPurchase: boolean;
  purchaseOrders: LinkedPO[];
  canRecordDelivery: boolean;
  canCreateDeliveryTrip: boolean;
  deliveries: Delivery[];
  relatedTrips: TripRow[];
  canReceivePayment: boolean;
  canPaySupplier: boolean;
  canIssueInvoice: boolean;
  invoiceSaleId: string | null;
  invoiceNumber: string | null;
  canProcessReturns: boolean;
  returns: ReturnRow[];
  customerPayments: CustomerPaymentRow[];
  supplierPayments: SupplierPaymentRow[];
}) {
  const router = useRouter();
  const [addLineOpen, setAddLineOpen] = useState(false);
  const [editLine, setEditLine] = useState<Line | null>(null);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [createPOOpen, setCreatePOOpen] = useState(false);
  const [deliveryOpen, setDeliveryOpen] = useState(false);
  const [custPayOpen, setCustPayOpen] = useState(false);
  const [suppPayOpen, setSuppPayOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [closing, setClosing] = useState(false);
  const [issuing, setIssuing] = useState(false);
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

  async function doClose() {
    if (!confirm("Close this order? It becomes read-only.")) return;
    setError(null);
    setClosing(true);
    const res = await fetch(`/api/orders/${order.id}/close`, { method: "POST" });
    const json = await res.json();
    setClosing(false);
    if (!res.ok) {
      setError(json?.error?.message || "Failed to close");
      return;
    }
    router.refresh();
  }

  async function doIssueInvoice() {
    if (!confirm("Issue a tax invoice for this order? This creates a sale record and moves the order to 'invoiced'.")) return;
    setError(null);
    setIssuing(true);
    const res = await fetch(`/api/orders/${order.id}/issue-invoice`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    const json = await res.json();
    setIssuing(false);
    if (!res.ok) {
      setError(json?.error?.message || "Failed to issue invoice");
      return;
    }
    router.refresh();
    // Open the print page in a new tab
    window.open(`/orders/${order.id}/invoice`, "_blank");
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

  async function unlinkPO(poId: string, poNumber: string) {
    if (!confirm(`Unlink ${poNumber}? This will delete the draft PO and its links.`)) return;
    const res = await fetch(`/api/orders/${order.id}/purchase-orders/${poId}`, {
      method: "DELETE",
    });
    const json = await res.json();
    if (!res.ok) {
      alert(json?.error?.message || "Failed to unlink");
      return;
    }
    router.refresh();
  }

  async function deleteDelivery(deliveryId: string, deliveryNumber: string) {
    if (!confirm(`Delete ${deliveryNumber}? The order will revert to "confirmed".`)) return;
    const res = await fetch(`/api/orders/${order.id}/delivery/${deliveryId}`, {
      method: "DELETE",
    });
    const json = await res.json();
    if (!res.ok) {
      alert(json?.error?.message || "Failed to delete delivery");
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
          {canIssueInvoice && (
            <button className={styles.primaryBtn} onClick={doIssueInvoice} disabled={issuing}>
              {issuing ? "Issuing…" : "Issue Tax Invoice"}
            </button>
          )}
          {canCreateDeliveryTrip && (
            <Link
              href={`/admin/services/trips/new?orderId=${order.id}`}
              className={styles.secondaryBtn}
            >
              🚛 Create delivery trip
            </Link>
          )}
          {canClose && (
            <button className={styles.primaryBtn} onClick={doClose} disabled={closing}>
              {closing ? "Closing…" : "Close order"}
            </button>
          )}
          {invoiceSaleId && (
            <a
              href={`/orders/${order.id}/invoice`}
              target="_blank"
              rel="noreferrer"
              className={styles.secondaryBtn}
            >
              View Invoice {invoiceNumber ?? ""}
            </a>
          )}
          {canProcessReturns && invoiceSaleId && (
            <a
              href={`/returns/new?saleId=${invoiceSaleId}&fromOrder=${order.id}`}
              className={styles.secondaryBtn}
            >
              Return goods
            </a>
          )}
          {["confirmed", "ordered", "delivered", "invoiced", "closed"].includes(order.status) && (
            invoiceSaleId ? (
              <a
                href={`/orders/${order.id}/payment-receipt`}
                target="_blank"
                rel="noreferrer"
                className={styles.secondaryBtn}
              >
                Print Payment Receipt
              </a>
            ) : (
              <a
                href={`/orders/${order.id}/proforma`}
                target="_blank"
                rel="noreferrer"
                className={styles.secondaryBtn}
              >
                Print Proforma
              </a>
            )
          )}
          {deliveries.length > 0 && (
            <a
              href={`/orders/${order.id}/delivery-note`}
              target="_blank"
              rel="noreferrer"
              className={styles.secondaryBtn}
            >
              Print Delivery Note
            </a>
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
          {(() => {
            const bal = Math.round((order.invoiceTotal - order.cashIn) * 100) / 100;
            if (bal > 0.001) {
              return (
                <div className={styles.kpi}>
                  <div className={styles.kpiLabel}>Balance due from customer</div>
                  <div className={`${styles.kpiValue} ${styles.debtRed}`}>
                    {formatNaira(bal)}
                  </div>
                  <div style={{ fontSize: 11, marginTop: 4, color: "var(--color-danger-fg)" }}>
                    Customer owes us
                  </div>
                </div>
              );
            }
            if (bal < -0.001) {
              return (
                <div className={styles.kpi}>
                  <div className={styles.kpiLabel}>Customer credit</div>
                  <div className={`${styles.kpiValue} ${styles.profitGreen}`}>
                    {formatNaira(Math.abs(bal))}
                  </div>
                  <div style={{ fontSize: 11, marginTop: 4, color: "var(--color-success-fg)" }}>
                    We owe the customer
                  </div>
                </div>
              );
            }
            return (
              <div className={styles.kpi}>
                <div className={styles.kpiLabel}>Customer balance</div>
                <div className={styles.kpiValue} style={{ color: "var(--color-text-muted)" }}>
                  ₦0.00
                </div>
                <div style={{ fontSize: 11, marginTop: 4, color: "var(--color-text-muted)" }}>
                  Fully paid
                </div>
              </div>
            );
          })()}
          {(() => {
            const supplierPaid = supplierPayments.reduce((s, p) => s + p.amount, 0);
            const bal = Math.round((order.supplierCostTotal - supplierPaid) * 100) / 100;
            if (bal > 0.001) {
              return (
                <div className={styles.kpi}>
                  <div className={styles.kpiLabel}>Still owed to suppliers</div>
                  <div className={`${styles.kpiValue} ${styles.debtRed}`}>
                    {formatNaira(bal)}
                  </div>
                  <div style={{ fontSize: 11, marginTop: 4, color: "var(--color-danger-fg)" }}>
                    We owe suppliers
                  </div>
                </div>
              );
            }
            if (bal < -0.001) {
              return (
                <div className={styles.kpi}>
                  <div className={styles.kpiLabel}>Suppliers overpaid</div>
                  <div className={`${styles.kpiValue} ${styles.profitGreen}`}>
                    {formatNaira(Math.abs(bal))}
                  </div>
                  <div style={{ fontSize: 11, marginTop: 4, color: "var(--color-success-fg)" }}>
                    Suppliers owe us (credit)
                  </div>
                </div>
              );
            }
            return (
              <div className={styles.kpi}>
                <div className={styles.kpiLabel}>Supplier balance</div>
                <div className={styles.kpiValue} style={{ color: "var(--color-text-muted)" }}>
                  ₦0.00
                </div>
                <div style={{ fontSize: 11, marginTop: 4, color: "var(--color-text-muted)" }}>
                  Fully paid
                </div>
              </div>
            );
          })()}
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

      {/* Returns */}
      {returns.length > 0 && (
        <div className={styles.card}>
          <div className={styles.cardHeader}>
            <h2 className={styles.cardTitle}>Returns ({returns.length})</h2>
          </div>
          <table className={styles.table} style={{ border: "none", borderRadius: 0 }}>
            <thead>
              <tr>
                <th>Return #</th>
                <th>Date</th>
                <th>Reason</th>
                <th>Status</th>
                <th className={styles.num}>Credit</th>
                <th className={styles.num}>Applied to invoice</th>
                <th className={styles.num}>Credited to customer</th>
              </tr>
            </thead>
            <tbody>
              {returns.map((r) => (
                <tr key={r.id}>
                  <td>
                    <Link href={`/returns/${r.id}`} className={styles.link}>
                      {r.returnNumber}
                    </Link>
                  </td>
                  <td className={styles.muted}>
                    {new Date(r.createdAt).toLocaleDateString("en-NG", { dateStyle: "medium" })}
                  </td>
                  <td className={styles.muted}>{r.reason}</td>
                  <td>
                    <span className={styles.badge} style={{ background: "#F3F4F6", color: "#4B5563" }}>
                      {r.status}
                    </span>
                  </td>
                  <td className={styles.num}>{formatNaira(r.totalCredit)}</td>
                  <td className={styles.num}>{formatNaira(r.appliedToSale)}</td>
                  <td className={styles.num}>{formatNaira(r.creditedToCustomer)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Linked Purchase Orders */}
      <div className={styles.card}>
        <div className={styles.cardHeader}>
          <h2 className={styles.cardTitle}>
            Linked Purchase Orders ({purchaseOrders.length})
          </h2>
          {canLinkPurchase && (
            <button className={styles.secondaryBtn} onClick={() => setCreatePOOpen(true)}>
              + Create PO
            </button>
          )}
        </div>

        {purchaseOrders.length === 0 ? (
          <div className={styles.muted}>
            No purchase orders yet.
            {canLinkPurchase && " Click + Create PO to place an order with a supplier."}
          </div>
        ) : (
          <table className={styles.table} style={{ border: "none", borderRadius: 0 }}>
            <thead>
              <tr>
                <th>PO #</th>
                <th>Supplier</th>
                <th>Destination</th>
                <th className={styles.num}>Lines</th>
                <th className={styles.num}>Cost</th>
                <th>Status</th>
                <th style={{ width: 90 }}></th>
              </tr>
            </thead>
            <tbody>
              {purchaseOrders.map((po) => (
                <tr key={po.id}>
                  <td>
                    <Link href={`/purchases/${po.id}`} className={styles.link}>
                      {po.orderNumber}
                    </Link>
                  </td>
                  <td>{po.supplier.name}</td>
                  <td className={styles.muted}>
                    {po.destination
                      ? po.destination.name
                      : [po.shippingState, po.shippingAddress].filter(Boolean).join(" · ") || "—"}
                  </td>
                  <td className={styles.num}>{po.linesCount}</td>
                  <td className={styles.num}>{formatNaira(po.totalCost)}</td>
                  <td>
                    <span className={styles.badge} style={{ background: "#F3F4F6", color: "#4B5563" }}>
                      {po.status}
                    </span>
                  </td>
                  <td className={styles.num}>
                    {canLinkPurchase && po.status === "draft" && po.receiptsCount === 0 && (
                      <button
                        className={styles.iconBtn}
                        title="Unlink"
                        onClick={() => unlinkPO(po.id, po.orderNumber)}
                      >
                        ×
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Customer payments */}
      <div className={styles.card}>
        <div className={styles.cardHeader}>
          <h2 className={styles.cardTitle}>
            Payments received ({customerPayments.length})
          </h2>
          <div style={{ display: "flex", gap: 8 }}>
            <Link
              href={`/orders/${order.id}/payment-receipt`}
              target="_blank"
              rel="noreferrer"
              className={styles.secondaryBtn}
            >
              Print receipt
            </Link>
            {canReceivePayment && (
              <button className={styles.secondaryBtn} onClick={() => setCustPayOpen(true)}>
                + Record payment received
              </button>
            )}
          </div>
        </div>
        {customerPayments.length === 0 ? (
          <div className={styles.muted}>
            No customer payments recorded yet.
            {canReceivePayment && " Click + Record payment received to add one."}
          </div>
        ) : (
          <table className={styles.table} style={{ border: "none", borderRadius: 0 }}>
            <thead>
              <tr>
                <th>Date</th>
                <th>Method</th>
                <th>Reference</th>
                <th>Notes</th>
                <th>Received by</th>
                <th className={styles.num}>Amount</th>
              </tr>
            </thead>
            <tbody>
              {customerPayments.map((p) => (
                <tr key={p.id}>
                  <td className={styles.muted}>
                    {new Date(p.createdAt).toLocaleString("en-NG", {
                      dateStyle: "short",
                      timeStyle: "short",
                    })}
                  </td>
                  <td>{p.method}</td>
                  <td className={styles.muted}>{p.reference || "—"}</td>
                  <td className={styles.muted}>{p.notes || "—"}</td>
                  <td className={styles.muted}>{p.receivedBy}</td>
                  <td className={styles.num}>{formatNaira(p.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Supplier payments */}
      <div className={styles.card}>
        <div className={styles.cardHeader}>
          <h2 className={styles.cardTitle}>
            Payments to suppliers ({supplierPayments.length})
          </h2>
          {canPaySupplier && (
            <button className={styles.secondaryBtn} onClick={() => setSuppPayOpen(true)}>
              + Pay supplier
            </button>
          )}
        </div>
        {supplierPayments.length === 0 ? (
          <div className={styles.muted}>
            No supplier payments recorded yet.
            {canPaySupplier && " Click + Pay supplier to add one."}
          </div>
        ) : (
          <table className={styles.table} style={{ border: "none", borderRadius: 0 }}>
            <thead>
              <tr>
                <th>Date</th>
                <th>Supplier</th>
                <th>Method</th>
                <th>Reference</th>
                <th>Paid by</th>
                <th className={styles.num}>Amount</th>
              </tr>
            </thead>
            <tbody>
              {supplierPayments.map((p) => (
                <tr key={p.id}>
                  <td className={styles.muted}>
                    {new Date(p.createdAt).toLocaleString("en-NG", {
                      dateStyle: "short",
                      timeStyle: "short",
                    })}
                  </td>
                  <td>{p.supplierName}</td>
                  <td>{p.method}</td>
                  <td className={styles.muted}>{p.reference || "—"}</td>
                  <td className={styles.muted}>{p.paidBy}</td>
                  <td className={styles.num}>{formatNaira(p.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Delivery */}
      <div className={styles.card}>
        <div className={styles.cardHeader}>
          <h2 className={styles.cardTitle}>Delivery</h2>
          {canRecordDelivery && deliveries.length === 0 && (
            <button className={styles.secondaryBtn} onClick={() => setDeliveryOpen(true)}>
              Record delivery
            </button>
          )}
        </div>

        {deliveries.length === 0 ? (
          <div className={styles.muted}>
            Not yet delivered.
            {canRecordDelivery && " Click Record delivery once the goods reach the customer."}
          </div>
        ) : (
          deliveries.map((d) => (
            <div key={d.id} style={{ marginBottom: 16 }}>
              <div className={styles.grid2} style={{ rowGap: 12 }}>
                <div>
                  <div className={styles.kpiLabel}>Delivery #</div>
                  <div style={{ fontWeight: 500 }}>{d.deliveryNumber}</div>
                </div>
                <div>
                  <div className={styles.kpiLabel}>Delivered at</div>
                  <div>
                    {d.deliveredAt
                      ? new Date(d.deliveredAt).toLocaleString("en-NG", {
                          dateStyle: "medium",
                          timeStyle: "short",
                        })
                      : "—"}
                  </div>
                </div>
                <div>
                  <div className={styles.kpiLabel}>Driver</div>
                  <div>
                    {d.deliveredBy || "—"}
                    {d.deliveredByPhone ? ` · ${d.deliveredByPhone}` : ""}
                  </div>
                </div>
                <div>
                  <div className={styles.kpiLabel}>Destination</div>
                  <div>
                    {[d.destinationState, d.destinationAddress].filter(Boolean).join(" · ") ||
                      "—"}
                  </div>
                </div>
                <div>
                  <div className={styles.kpiLabel}>Cost we paid</div>
                  <div>{formatNaira(d.deliveryCostPaidByUs)}</div>
                </div>
                <div>
                  <div className={styles.kpiLabel}>Billed to customer</div>
                  <div>{formatNaira(d.deliveryBilledToCustomer)}</div>
                </div>
              </div>
              {d.proofNotes && (
                <div style={{ marginTop: 12 }}>
                  <div className={styles.kpiLabel}>Notes</div>
                  <div style={{ whiteSpace: "pre-wrap" }}>{d.proofNotes}</div>
                </div>
              )}
              <div style={{ marginTop: 12, display: "flex", gap: 8, justifyContent: "flex-end" }}>
                {canRecordDelivery && (
                  <>
                    <button
                      className={styles.secondaryBtn}
                      onClick={() => setDeliveryOpen(true)}
                    >
                      Edit delivery
                    </button>
                    <button
                      className={styles.dangerBtn}
                      onClick={() => deleteDelivery(d.id, d.deliveryNumber)}
                    >
                      Delete
                    </button>
                  </>
                )}
              </div>
            </div>
          ))
        )}
      </div>

      {/* Delivery trips (Services) */}
      <div className={styles.card}>
        <div className={styles.cardHeader}>
          <h2 className={styles.cardTitle}>Delivery trips ({relatedTrips.length})</h2>
          {canCreateDeliveryTrip && relatedTrips.length > 0 && (
            <Link
              href={`/admin/services/trips/new?orderId=${order.id}`}
              className={styles.secondaryBtn}
            >
              + Add another trip
            </Link>
          )}
        </div>

        {relatedTrips.length === 0 ? (
          <div className={styles.muted}>
            No truck trips linked to this order yet.
            {canCreateDeliveryTrip &&
              " Click “🚛 Create delivery trip” above to record one."}
          </div>
        ) : (
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr>
                <th style={{ textAlign: "left", padding: 8 }}>Trip #</th>
                <th style={{ textAlign: "left", padding: 8 }}>Date</th>
                <th style={{ textAlign: "left", padding: 8 }}>Truck</th>
                <th style={{ textAlign: "left", padding: 8 }}>Driver</th>
                <th style={{ textAlign: "left", padding: 8 }}>Route</th>
                <th style={{ textAlign: "right", padding: 8 }}>Revenue</th>
                <th style={{ textAlign: "right", padding: 8 }}>Cost</th>
                <th style={{ textAlign: "right", padding: 8 }}>Profit</th>
                <th style={{ padding: 8 }}></th>
              </tr>
            </thead>
            <tbody>
              {relatedTrips.map((t) => (
                <tr key={t.id}>
                  <td style={{ padding: 8, fontWeight: 500 }}>{t.tripNumber}</td>
                  <td style={{ padding: 8, color: "var(--color-text-muted)" }}>
                    {new Date(t.tripDate).toLocaleDateString("en-NG", {
                      dateStyle: "medium",
                    })}
                  </td>
                  <td style={{ padding: 8 }}>{t.truckSerialCode}</td>
                  <td style={{ padding: 8 }}>{t.driverName}</td>
                  <td style={{ padding: 8, color: "var(--color-text-muted)" }}>
                    {t.origin} → {t.destination}
                  </td>
                  <td style={{ padding: 8, textAlign: "right" }}>
                    {formatNaira(t.customerCharge)}
                  </td>
                  <td style={{ padding: 8, textAlign: "right" }}>
                    −{formatNaira(t.totalTripCost)}
                  </td>
                  <td
                    style={{
                      padding: 8,
                      textAlign: "right",
                      color:
                        t.grossProfit >= 0
                          ? "var(--color-success-fg)"
                          : "var(--color-danger-fg)",
                    }}
                  >
                    {formatNaira(t.grossProfit)}
                  </td>
                  <td style={{ padding: 8 }}>
                    <Link
                      href={`/admin/services/trips/${t.id}`}
                      style={{ color: "var(--color-primary, #0066cc)", fontSize: 13 }}
                    >
                      view →
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr style={{ borderTop: "2px solid var(--color-border)" }}>
                <td colSpan={5} style={{ padding: 8, fontWeight: 600 }}>
                  Delivery totals
                </td>
                <td style={{ padding: 8, textAlign: "right", fontWeight: 600 }}>
                  {formatNaira(
                    relatedTrips.reduce((s, t) => s + t.customerCharge, 0)
                  )}
                </td>
                <td style={{ padding: 8, textAlign: "right", fontWeight: 600 }}>
                  −
                  {formatNaira(
                    relatedTrips.reduce((s, t) => s + t.totalTripCost, 0)
                  )}
                </td>
                <td
                  style={{
                    padding: 8,
                    textAlign: "right",
                    fontWeight: 600,
                    color:
                      relatedTrips.reduce((s, t) => s + t.grossProfit, 0) >= 0
                        ? "var(--color-success-fg)"
                        : "var(--color-danger-fg)",
                  }}
                >
                  {formatNaira(
                    relatedTrips.reduce((s, t) => s + t.grossProfit, 0)
                  )}
                </td>
                <td style={{ padding: 8 }}></td>
              </tr>
            </tfoot>
          </table>
        )}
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

      {createPOOpen && (
        <CreatePOModal
          order={order}
          onClose={() => setCreatePOOpen(false)}
          onSaved={() => {
            setCreatePOOpen(false);
            router.refresh();
          }}
        />
      )}

      {deliveryOpen && (
        <DeliveryModal
          order={order}
          existing={deliveries[0] ?? null}
          onClose={() => setDeliveryOpen(false)}
          onSaved={() => {
            setDeliveryOpen(false);
            router.refresh();
          }}
        />
      )}

      {custPayOpen && (
        <CustomerPaymentModal
          order={order}
          outstanding={Math.max(0, order.invoiceTotal - order.cashIn)}
          onClose={() => setCustPayOpen(false)}
          onSaved={() => {
            setCustPayOpen(false);
            router.refresh();
          }}
        />
      )}

      {suppPayOpen && (
        <SupplierPaymentModal
          order={order}
          purchaseOrders={purchaseOrders}
          outstandingSupplierCost={Math.max(
            0,
            order.supplierCostTotal - supplierPayments.reduce((s, p) => s + p.amount, 0)
          )}
          onClose={() => setSuppPayOpen(false)}
          onSaved={() => {
            setSuppPayOpen(false);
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

// ─────────────────────────────────────────────────
// Create PO modal
// ─────────────────────────────────────────────────
type Supplier = { id: string; name: string };

type POLineState = {
  orderLineId: string;
  productVariantId: string;
  productName: string;
  sku: string;
  baseUnit: string;
  maxQty: number;              // order qty − already linked
  included: boolean;
  orderedQty: string;
  unitCost: string;
};

function CreatePOModal({
  order,
  onClose,
  onSaved,
}: {
  order: Order;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [supplierId, setSupplierId] = useState("");
  const [notes, setNotes] = useState("");
  const [lines, setLines] = useState<POLineState[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/suppliers").then((r) => r.json()).then((j) => setSuppliers(j.data || []));
  }, []);

  // Build the initial line list from the order's lines
  useEffect(() => {
    const initial: POLineState[] = order.lines
      .map((l) => {
        const alreadyLinked = l.purchaseLinks.reduce((s, pl) => s + pl.quantityLinked, 0);
        const remaining = l.quantity - alreadyLinked;
        return {
          orderLineId: l.id,
          productVariantId: l.productVariantId,
          productName: l.productName,
          sku: l.sku,
          baseUnit: l.baseUnit,
          maxQty: remaining,
          included: remaining > 0.001,
          orderedQty: remaining > 0.001 ? String(remaining) : "",
          unitCost: l.costUnitPrice != null ? String(l.costUnitPrice) : "",
        };
      })
      .filter((l) => l.maxQty > 0.001);
    setLines(initial);
  }, [order.lines]);

  function toggleLine(idx: number) {
    setLines((ls) =>
      ls.map((l, i) => (i === idx ? { ...l, included: !l.included } : l))
    );
  }

  function updateLine(idx: number, patch: Partial<POLineState>) {
    setLines((ls) => ls.map((l, i) => (i === idx ? { ...l, ...patch } : l)));
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!supplierId) { setError("Select a supplier"); return; }

    const included = lines.filter((l) => l.included);
    if (included.length === 0) { setError("Select at least one line"); return; }

    const payloadLines = included.map((l) => {
      const qty = Number(l.orderedQty);
      const cost = Number(l.unitCost);
      if (!Number.isFinite(qty) || qty <= 0) throw new Error(`Invalid qty for ${l.sku}`);
      if (!Number.isFinite(cost) || cost < 0) throw new Error(`Invalid cost for ${l.sku}`);
      if (qty > l.maxQty + 0.001) throw new Error(`Qty for ${l.sku} exceeds ${l.maxQty}`);
      return {
        productVariantId: l.productVariantId,
        orderedQty: qty,
        unitCost: cost,
      };
    });

    setLoading(true);
    const res = await fetch(`/api/orders/${order.id}/purchase-orders`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        supplierId,
        notes: notes || null,
        lines: payloadLines,
      }),
    });
    const json = await res.json();
    setLoading(false);
    if (!res.ok) {
      setError(json?.error?.message || "Failed to create PO");
      return;
    }
    onSaved();
  }

  const totalCost = lines
    .filter((l) => l.included)
    .reduce((s, l) => {
      const q = Number(l.orderedQty) || 0;
      const c = Number(l.unitCost) || 0;
      return s + q * c;
    }, 0);

  return (
    <div className={styles.overlay} onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className={styles.modal} style={{ maxWidth: 720 }}>
        <h2 className={styles.modalTitle}>Create purchase order for {order.orderNumber}</h2>
        {error && <div className={styles.error}>{error}</div>}

        <form onSubmit={submit}>
          <div className={styles.field}>
            <label className={styles.label}>Supplier</label>
            <select
              className={styles.select2}
              value={supplierId}
              onChange={(e) => setSupplierId(e.target.value)}
              required
            >
              <option value="">— Select —</option>
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </div>

          <div className={styles.field}>
            <label className={styles.label}>Ship directly to customer</label>
            <div
              style={{
                background: "var(--color-surface-alt)",
                border: "1px solid var(--color-border)",
                borderRadius: "var(--radius-md)",
                padding: "10px 14px",
                fontSize: 13,
              }}
            >
              {order.destinationState || order.destinationAddress ? (
                <>
                  {order.destinationState && (
                    <div>
                      <strong>State:</strong> {order.destinationState}
                    </div>
                  )}
                  {order.destinationAddress && (
                    <div>
                      <strong>Address:</strong> {order.destinationAddress}
                    </div>
                  )}
                </>
              ) : (
                <span className={styles.muted}>
                  No destination set on this order. Update the order first.
                </span>
              )}
            </div>
            <div className={styles.hint}>
              Goods will ship from the supplier directly to the customer. No branch receipt is required.
            </div>
          </div>

          <div style={{ marginTop: 16 }}>
            <div className={styles.kpiLabel}>Lines to order</div>
            <table className={styles.table} style={{ fontSize: 13 }}>
              <thead>
                <tr>
                  <th style={{ width: 40 }}></th>
                  <th>Product</th>
                  <th className={styles.num}>Ordered</th>
                  <th className={styles.num}>Qty to order</th>
                  <th className={styles.num}>Cost / unit</th>
                  <th className={styles.num}>Line cost</th>
                </tr>
              </thead>
              <tbody>
                {lines.map((l, i) => {
                  const lineCost =
                    (Number(l.orderedQty) || 0) * (Number(l.unitCost) || 0);
                  return (
                    <tr key={l.orderLineId}>
                      <td>
                        <input
                          type="checkbox"
                          checked={l.included}
                          onChange={() => toggleLine(i)}
                        />
                      </td>
                      <td>
                        <div>{l.productName}</div>
                        <div className={styles.muted}>
                          <span className={styles.code}>{l.sku}</span> · {l.baseUnit}
                        </div>
                      </td>
                      <td className={styles.num}>{l.maxQty} {l.baseUnit}</td>
                      <td className={styles.num}>
                        <input
                          className={styles.input}
                          style={{ width: 90, padding: "4px 8px", height: 32, textAlign: "right" }}
                          type="number"
                          step="0.001"
                          min="0"
                          max={l.maxQty}
                          value={l.orderedQty}
                          disabled={!l.included}
                          onChange={(e) => updateLine(i, { orderedQty: e.target.value })}
                        />
                      </td>
                      <td className={styles.num}>
                        <input
                          className={styles.input}
                          style={{ width: 110, padding: "4px 8px", height: 32, textAlign: "right" }}
                          type="number"
                          step="0.01"
                          min="0"
                          value={l.unitCost}
                          disabled={!l.included}
                          onChange={(e) => updateLine(i, { unitCost: e.target.value })}
                          required={l.included}
                        />
                      </td>
                      <td className={styles.num}>
                        {l.included ? formatNaira(lineCost) : "—"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className={styles.field} style={{ marginTop: 16 }}>
            <label className={styles.label}>Notes (optional)</label>
            <input
              className={styles.input}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>

          <div className={styles.formActions}>
            <div style={{ marginRight: "auto", fontWeight: 600 }}>
              Total: {formatNaira(totalCost)}
            </div>
            <button type="button" className={styles.secondaryBtn} onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className={styles.primaryBtn} disabled={loading}>
              {loading ? "Creating…" : "Create PO"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────
// Delivery modal (record or edit)
// ─────────────────────────────────────────────────
function DeliveryModal({
  order,
  existing,
  onClose,
  onSaved,
}: {
  order: Order;
  existing: Delivery | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const isEdit = !!existing;
  const [deliveredAt, setDeliveredAt] = useState(
    existing?.deliveredAt
      ? new Date(existing.deliveredAt).toISOString().slice(0, 16)
      : new Date().toISOString().slice(0, 16)
  );
  const [deliveredBy, setDeliveredBy] = useState(existing?.deliveredBy ?? "");
  const [deliveredByPhone, setDeliveredByPhone] = useState(existing?.deliveredByPhone ?? "");
  const [deliveryCostPaidByUs, setDeliveryCostPaidByUs] = useState(
    existing ? String(existing.deliveryCostPaidByUs) : ""
  );
  const [deliveryBilledToCustomer, setDeliveryBilledToCustomer] = useState(
    existing ? String(existing.deliveryBilledToCustomer) : ""
  );
  const [deliveryPaidBy, setDeliveryPaidBy] = useState<"us" | "customer">(
    (existing?.deliveryPaidBy as "us" | "customer") ?? "us"
  );
  const [proofNotes, setProofNotes] = useState(existing?.proofNotes ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const cost = Number(deliveryCostPaidByUs);
    const billed = Number(deliveryBilledToCustomer) || 0;
    if (!Number.isFinite(cost) || cost < 0) {
      setError("Cost we paid must be a non-negative number");
      return;
    }
    if (!Number.isFinite(billed) || billed < 0) {
      setError("Billed amount must be non-negative");
      return;
    }

    setSaving(true);

    const url = isEdit
      ? `/api/orders/${order.id}/delivery/${existing!.id}`
      : `/api/orders/${order.id}/delivery`;
    const method = isEdit ? "PATCH" : "POST";
    const body = {
      deliveredAt: deliveredAt ? new Date(deliveredAt).toISOString() : null,
      deliveredBy: deliveredBy || null,
      deliveredByPhone: deliveredByPhone || null,
      deliveryCostPaidByUs: cost,
      deliveryBilledToCustomer: billed,
      deliveryPaidBy,
      proofNotes: proofNotes || null,
    };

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
        <h2 className={styles.modalTitle}>
          {isEdit ? `Edit ${existing!.deliveryNumber}` : "Record delivery"}
        </h2>
        {error && <div className={styles.error}>{error}</div>}
        <form onSubmit={submit}>
          <div className={styles.grid2}>
            <div className={styles.field}>
              <label className={styles.label}>Delivered at</label>
              <input
                className={styles.input}
                type="datetime-local"
                value={deliveredAt}
                onChange={(e) => setDeliveredAt(e.target.value)}
              />
            </div>
            <div className={styles.field}>
              <label className={styles.label}>Paid by</label>
              <select
                className={styles.select2}
                value={deliveryPaidBy}
                onChange={(e) => setDeliveryPaidBy(e.target.value as "us" | "customer")}
              >
                <option value="us">Us</option>
                <option value="customer">Customer</option>
              </select>
            </div>
            <div className={styles.field}>
              <label className={styles.label}>Driver name</label>
              <input
                className={styles.input}
                value={deliveredBy}
                onChange={(e) => setDeliveredBy(e.target.value)}
              />
            </div>
            <div className={styles.field}>
              <label className={styles.label}>Driver phone</label>
              <input
                className={styles.input}
                value={deliveredByPhone}
                onChange={(e) => setDeliveredByPhone(e.target.value)}
              />
            </div>
            <div className={styles.field}>
              <label className={styles.label}>Cost we paid (₦)</label>
              <input
                className={styles.input}
                type="number"
                step="0.01"
                min="0"
                value={deliveryCostPaidByUs}
                onChange={(e) => setDeliveryCostPaidByUs(e.target.value)}
                required
              />
            </div>
            <div className={styles.field}>
              <label className={styles.label}>
                Billed to customer (₦)
                {order.deliveryBillingMode === "included" && (
                  <span className={styles.muted}> — baked into prices, so 0</span>
                )}
              </label>
              <input
                className={styles.input}
                type="number"
                step="0.01"
                min="0"
                value={deliveryBilledToCustomer}
                onChange={(e) => setDeliveryBilledToCustomer(e.target.value)}
                disabled={order.deliveryBillingMode === "included"}
              />
            </div>
          </div>

          <div className={styles.field}>
            <label className={styles.label}>Proof notes (optional)</label>
            <textarea
              className={styles.textarea}
              value={proofNotes}
              onChange={(e) => setProofNotes(e.target.value)}
              placeholder="e.g. Signed by customer's store manager, waybill #12345"
            />
          </div>

          <div className={styles.formActions}>
            <button type="button" className={styles.secondaryBtn} onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className={styles.primaryBtn} disabled={saving}>
              {saving ? "Saving…" : isEdit ? "Save changes" : "Record delivery"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────
// Customer payment modal
// ─────────────────────────────────────────────────
function CustomerPaymentModal({
  order,
  outstanding,
  onClose,
  onSaved,
}: {
  order: Order;
  outstanding: number;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [amount, setAmount] = useState(String(outstanding.toFixed(2)));
  const [method, setMethod] = useState<"cash" | "transfer" | "pos">("transfer");
  const [reference, setReference] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const amt = Number(amount);
    if (!Number.isFinite(amt) || amt <= 0) {
      setError("Amount must be greater than zero");
      return;
    }
    setSaving(true);
    const res = await fetch(`/api/orders/${order.id}/customer-payments`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        idempotencyKey: crypto.randomUUID(),
        amount: amt,
        method,
        reference: reference || null,
        notes: notes || null,
      }),
    });
    const json = await res.json();
    setSaving(false);
    if (!res.ok) {
      setError(json?.error?.message || "Failed to record payment");
      return;
    }
    onSaved();
  }

  return (
    <div className={styles.overlay} onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className={styles.modal}>
        <h2 className={styles.modalTitle}>Record payment received</h2>
        <p className={styles.muted} style={{ marginBottom: 16 }}>
          Order <strong>{order.orderNumber}</strong> · Outstanding {formatNaira(outstanding)}
        </p>
        {error && <div className={styles.error}>{error}</div>}
        <form onSubmit={submit}>
          <div className={styles.grid2}>
            <div className={styles.field}>
              <label className={styles.label}>Amount (₦)</label>
              <input
                className={styles.input}
                type="number"
                step="0.01"
                min="0"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                required
              />
            </div>
            <div className={styles.field}>
              <label className={styles.label}>Method</label>
              <select
                className={styles.select2}
                value={method}
                onChange={(e) =>
                  setMethod(e.target.value as "cash" | "transfer" | "pos")
                }
              >
                <option value="cash">Cash</option>
                <option value="transfer">Bank transfer</option>
                <option value="pos">POS</option>
              </select>
            </div>
          </div>
          <div className={styles.field}>
            <label className={styles.label}>Reference (optional)</label>
            <input
              className={styles.input}
              value={reference}
              onChange={(e) => setReference(e.target.value)}
              placeholder="e.g. Transfer ref"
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
          <div className={styles.formActions}>
            <button type="button" className={styles.secondaryBtn} onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className={styles.primaryBtn} disabled={saving}>
              {saving ? "Recording…" : "Record payment"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────
// Supplier payment modal
// ─────────────────────────────────────────────────
function SupplierPaymentModal({
  order,
  purchaseOrders,
  outstandingSupplierCost,
  onClose,
  onSaved,
}: {
  order: Order;
  purchaseOrders: LinkedPO[];
  outstandingSupplierCost: number;
  onClose: () => void;
  onSaved: () => void;
}) {
  // Extract unique suppliers from linked POs
  const uniqueSuppliers = Array.from(
    new Map(purchaseOrders.map((po) => [po.supplier.id, po.supplier])).values()
  );

  const [supplierId, setSupplierId] = useState(
    uniqueSuppliers.length === 1 ? uniqueSuppliers[0].id : ""
  );
  const [amount, setAmount] = useState(String(outstandingSupplierCost.toFixed(2)));
  const [method, setMethod] = useState<"cash" | "transfer" | "pos" | "cheque">("transfer");
  const [reference, setReference] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!supplierId) {
      setError("Select a supplier");
      return;
    }
    const amt = Number(amount);
    if (!Number.isFinite(amt) || amt <= 0) {
      setError("Amount must be greater than zero");
      return;
    }
    setSaving(true);
    const res = await fetch(`/api/orders/${order.id}/supplier-payments`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        idempotencyKey: crypto.randomUUID(),
        supplierId,
        amount: amt,
        method,
        reference: reference || null,
        notes: notes || null,
      }),
    });
    const json = await res.json();
    setSaving(false);
    if (!res.ok) {
      setError(json?.error?.message || "Failed to record payment");
      return;
    }
    onSaved();
  }

  return (
    <div className={styles.overlay} onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className={styles.modal}>
        <h2 className={styles.modalTitle}>Pay supplier</h2>
        <p className={styles.muted} style={{ marginBottom: 16 }}>
          Order <strong>{order.orderNumber}</strong> · Still owed {formatNaira(outstandingSupplierCost)}
        </p>
        {error && <div className={styles.error}>{error}</div>}
        <form onSubmit={submit}>
          <div className={styles.field}>
            <label className={styles.label}>Supplier</label>
            {uniqueSuppliers.length === 0 ? (
              <div className={styles.muted}>No linked suppliers. Create a PO first.</div>
            ) : (
              <select
                className={styles.select2}
                value={supplierId}
                onChange={(e) => setSupplierId(e.target.value)}
                required
              >
                <option value="">— Select —</option>
                {uniqueSuppliers.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            )}
          </div>
          <div className={styles.grid2}>
            <div className={styles.field}>
              <label className={styles.label}>Amount (₦)</label>
              <input
                className={styles.input}
                type="number"
                step="0.01"
                min="0"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                required
              />
            </div>
            <div className={styles.field}>
              <label className={styles.label}>Method</label>
              <select
                className={styles.select2}
                value={method}
                onChange={(e) =>
                  setMethod(e.target.value as "cash" | "transfer" | "pos" | "cheque")
                }
              >
                <option value="cash">Cash</option>
                <option value="transfer">Bank transfer</option>
                <option value="pos">POS</option>
                <option value="cheque">Cheque</option>
              </select>
            </div>
          </div>
          <div className={styles.field}>
            <label className={styles.label}>Reference (optional)</label>
            <input
              className={styles.input}
              value={reference}
              onChange={(e) => setReference(e.target.value)}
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
          <div className={styles.formActions}>
            <button type="button" className={styles.secondaryBtn} onClick={onClose}>
              Cancel
            </button>
            <button
              type="submit"
              className={styles.primaryBtn}
              disabled={saving || uniqueSuppliers.length === 0}
            >
              {saving ? "Recording…" : "Record payment"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
