import { notFound } from "next/navigation";
import Link from "next/link";
import { prisma } from "@/lib/db";
import { getAuthContext } from "@/lib/rbac";
import { redirect } from "next/navigation";
import { formatNaira } from "@/lib/utils";
import PrintButton from "../_shared/print-button";
import styles from "../_shared/order-print.module.css";

export default async function ProformaPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await getAuthContext();
  if (!ctx) redirect("/login");

  const { id } = await params;

  const order = await prisma.order.findFirst({
    where: { id, businessId: ctx.session.businessId },
    include: {
      business: true,
      customer: true,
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
  });
  if (!order) notFound();

  const dateStr = new Date(order.orderDate).toLocaleDateString("en-NG", {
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
          <PrintButton label="Print proforma" />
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
            <h1 className={styles.docTitle}>Proforma Invoice</h1>
            <div className={styles.docNumber}>{order.orderNumber}</div>
            <div className={styles.docDate}>{dateStr}</div>
            <div style={{ marginTop: 8 }}>
              <span className={`${styles.badge} ${styles.badgeProforma}`}>Proforma — not a tax invoice</span>
            </div>
          </div>
        </div>

        <div className={styles.infoGrid}>
          <div className={styles.infoBlock}>
            <div className={styles.infoLabel}>Bill to</div>
            <div className={styles.infoValue}>
              <strong>{order.customer.name}</strong>
              {order.customer.phone && <div>{order.customer.phone}</div>}
              {order.customer.email && <div>{order.customer.email}</div>}
              {order.customer.address && <div>{order.customer.address}</div>}
            </div>
          </div>
          <div className={styles.infoBlock}>
            <div className={styles.infoLabel}>Ship to</div>
            <div className={styles.infoValue}>
              {order.destinationState && <div><strong>State:</strong> {order.destinationState}</div>}
              {order.destinationAddress && <div><strong>Address:</strong> {order.destinationAddress}</div>}
              {!order.destinationState && !order.destinationAddress && (
                <div style={{ color: "#667085" }}>Not specified</div>
              )}
              {order.expectedDeliveryDate && (
                <div style={{ marginTop: 6 }}>
                  <strong>Expected delivery:</strong>{" "}
                  {new Date(order.expectedDeliveryDate).toLocaleDateString("en-NG", { dateStyle: "medium" })}
                </div>
              )}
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
            {order.lines.map((l) => (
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
                  {Number(l.quantity)} {l.productVariant.baseUnit}
                </td>
                <td className={styles.num}>{formatNaira(Number(l.sellingUnitPrice))}</td>
                <td className={styles.num}>{formatNaira(Number(l.lineTotal))}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className={styles.totalsWrap}>
          <div className={styles.totals}>
            <div className={styles.totalRow}>
              <span>Subtotal</span>
              <strong>{formatNaira(Number(order.sellingSubtotal))}</strong>
            </div>
            {order.deliveryBillingMode === "separate" && Number(order.deliveryBilledToCustomer) > 0 && (
              <div className={styles.totalRow}>
                <span>Delivery</span>
                <strong>{formatNaira(Number(order.deliveryBilledToCustomer))}</strong>
              </div>
            )}
            <div className={`${styles.totalRow} ${styles.grand}`}>
              <span>Total</span>
              <strong>{formatNaira(Number(order.invoiceTotal))}</strong>
            </div>
          </div>
        </div>

        {order.notes && (
          <div className={styles.notesBlock}>
            <div className={styles.notesLabel}>Notes</div>
            <div style={{ whiteSpace: "pre-wrap" }}>{order.notes}</div>
          </div>
        )}

        <div className={styles.footer}>
          This is a proforma invoice for confirmation purposes only. It is not a valid tax invoice.
        </div>
      </div>
    </div>
  );
}
