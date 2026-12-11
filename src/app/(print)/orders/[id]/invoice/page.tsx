import { notFound } from "next/navigation";
import Link from "next/link";
import { prisma } from "@/lib/db";
import { getAuthContext } from "@/lib/rbac";
import { redirect } from "next/navigation";
import { formatNaira } from "@/lib/utils";
import PrintButton from "../_shared/print-button";
import styles from "../_shared/order-print.module.css";

export default async function TaxInvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await getAuthContext();
  if (!ctx) redirect("/login");

  const { id } = await params;

  const order = await prisma.order.findFirst({
    where: { id, businessId: ctx.session.businessId },
    include: {
      business: true,
      customer: true,
      sales: {
        include: {
          payments: true,
          lines: {
            include: {
              productVariant: {
                select: {
                  sku: true,
                  colour: true,
                  size: true,
                  baseUnit: true,
                  product: { select: { name: true } },
                },
              },
            },
          },
        },
      },
    },
  });
  if (!order) notFound();

  const sale = order.sales[0];
  if (!sale) notFound();

  const dateStr = new Date(sale.createdAt).toLocaleDateString("en-NG", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  return (
    <div className={styles.page}>
      <div className={styles.toolbar}>
        <Link href={`/orders/${order.id}`} className={styles.backBtn}>
          ← Back to order
        </Link>
        <div className={styles.toolbarRight}>
          <PrintButton label="Print invoice" />
        </div>
      </div>

      <div className={styles.doc}>
        <div className={styles.docHeader}>
          <div className={styles.businessBlock}>
            <div className={styles.businessName}>{order.business.name}</div>
            <div className={styles.businessMeta}>
              {order.business.currency} · {order.business.timezone}
            </div>
          </div>
          <div className={styles.docTitleBlock}>
            <h1 className={styles.docTitle}>Tax Invoice</h1>
            <div className={styles.docNumber}>{sale.invoiceNumber}</div>
            <div className={styles.docDate}>{dateStr}</div>
            <div style={{ marginTop: 8 }}>
              <span className={`${styles.badge} ${styles.badgeTax}`}>Official invoice</span>
            </div>
          </div>
        </div>

        <div className={styles.infoGrid}>
          <div className={styles.infoBlock}>
            <div className={styles.infoLabel}>Bill to</div>
            <div className={styles.infoValue}>
              <strong>{order.customer?.name ?? "—"}</strong>
              {order.customer?.phone && <div>{order.customer.phone}</div>}
              {order.customer?.email && <div>{order.customer.email}</div>}
              {order.customer?.address && <div>{order.customer.address}</div>}
            </div>
          </div>
          <div className={styles.infoBlock}>
            <div className={styles.infoLabel}>Invoice details</div>
            <div className={styles.infoValue}>
              <div><strong>Order:</strong> {order.orderNumber}</div>
              {order.destinationState && <div><strong>Deliver to:</strong> {order.destinationState}</div>}
              {order.destinationAddress && <div>{order.destinationAddress}</div>}
            </div>
          </div>
        </div>

        <table className={styles.table}>
          <thead>
            <tr>
              <th>Item</th>
              <th className={styles.num}>Qty</th>
              <th className={styles.num}>Unit price</th>
              <th className={styles.num}>Line total</th>
            </tr>
          </thead>
          <tbody>
            {sale.lines.map((l) => (
              <tr key={l.id}>
                <td>
                  <div className={styles.itemName}>{l.productVariant.product.name}</div>
                  <div className={styles.itemSku}>
                    {l.productVariant.sku}
                    {l.productVariant.colour ? ` · ${l.productVariant.colour}` : ""}
                    {l.productVariant.size ? ` · ${l.productVariant.size}` : ""}
                  </div>
                </td>
                <td className={styles.num}>
                  {l.piecesPerCartonSnap != null ? (
                    <>
                      {l.soldCartons ? `${l.soldCartons} ctn` : ""}
                      {l.soldCartons && l.soldPieces ? " + " : ""}
                      {l.soldPieces ? `${l.soldPieces} pcs` : ""}
                    </>
                  ) : (
                    <>
                      {l.piecesPerCartonSnap != null ? (<>{l.soldCartons ? `${l.soldCartons} ctn` : ""}{l.soldCartons && l.soldPieces ? " + " : ""}{l.soldPieces ? `${l.soldPieces} pcs` : ""}</>) : (<>{l.piecesPerCartonSnap != null ? (<>{l.soldCartons ? `${l.soldCartons} ctn` : ""}{l.soldCartons && l.soldPieces ? " + " : ""}{l.soldPieces ? `${l.soldPieces} pcs` : ""}</>) : (<>{l.piecesPerCartonSnap != null ? (<>{l.soldCartons ? `${l.soldCartons} ctn` : ""}{l.soldCartons && l.soldPieces ? " + " : ""}{l.soldPieces ? `${l.soldPieces} pcs` : ""}</>) : (<>{Number(l.quantity)} {l.productVariant.baseUnit}</>)}</>)}</>)}
                    </>
                  )}
                </td>
                <td className={styles.num}>{formatNaira(Number(l.unitPrice))}</td>
                <td className={styles.num}>{formatNaira(Number(l.lineTotal))}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className={styles.totalsWrap}>
          <div className={styles.totals}>
            <div className={styles.totalRow}>
              <span>Subtotal</span>
              <strong>{formatNaira(Number(sale.subtotal))}</strong>
            </div>
            <div className={`${styles.totalRow} ${styles.grand}`}>
              <span>Invoice total</span>
              <strong>{formatNaira(Number(sale.total))}</strong>
            </div>
            <div className={styles.totalRow} style={{ marginTop: 12 }}>
              <span>Paid</span>
              <strong>{formatNaira(Number(sale.paidTotal))}</strong>
            </div>
            {Number(sale.balanceDue) > 0.001 && (
              <div className={styles.totalRow} style={{ color: "#991B1B", fontWeight: 600 }}>
                <span>Balance due</span>
                <strong>{formatNaira(Number(sale.balanceDue))}</strong>
              </div>
            )}
          </div>
        </div>

        {sale.payments.length > 0 && (
          <div className={styles.notesBlock}>
            <div className={styles.notesLabel}>Payments received</div>
            <table style={{ width: "100%", fontSize: 12, borderCollapse: "collapse" }}>
              <thead>
                <tr>
                  <th style={{ textAlign: "left", padding: "4px 0", fontSize: 10, color: "#667085", textTransform: "uppercase" }}>Date</th>
                  <th style={{ textAlign: "left", padding: "4px 0", fontSize: 10, color: "#667085", textTransform: "uppercase" }}>Method</th>
                  <th style={{ textAlign: "right", padding: "4px 0", fontSize: 10, color: "#667085", textTransform: "uppercase" }}>Amount</th>
                </tr>
              </thead>
              <tbody>
                {sale.payments.map((p) => (
                  <tr key={p.id}>
                    <td style={{ padding: "4px 0" }}>
                      {new Date(p.createdAt).toLocaleDateString("en-NG", { dateStyle: "short" })}
                    </td>
                    <td style={{ padding: "4px 0" }}>{p.method}</td>
                    <td style={{ padding: "4px 0", textAlign: "right" }}>
                      {formatNaira(Number(p.amount))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {sale.notes && (
          <div className={styles.notesBlock}>
            <div className={styles.notesLabel}>Notes</div>
            <div style={{ whiteSpace: "pre-wrap" }}>{sale.notes}</div>
          </div>
        )}

        <div className={styles.footer}>
          Thank you for your business. Please retain this tax invoice for your records.
        </div>
      </div>
    </div>
  );
}
