import { notFound } from "next/navigation";
import Link from "next/link";
import { prisma } from "@/lib/db";
import { getAuthContext } from "@/lib/rbac";
import { redirect } from "next/navigation";
import { formatNaira } from "@/lib/utils";
import PrintButton from "../_shared/print-button";
import styles from "../_shared/order-print.module.css";

export default async function PaymentReceiptPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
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
        orderBy: { id: "asc" },
      },
      customerPayments: {
        include: {
          receivedByUser: { select: { name: true } },
        },
        orderBy: { createdAt: "asc" },
      },
    },
  });
  if (!order) notFound();

  const dateStr = new Date().toLocaleDateString("en-NG", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  const productAmount = Number(order.sellingSubtotal);
  const deliveryAmount =
    order.deliveryBillingMode === "separate"
      ? Number(order.deliveryBilledToCustomer)
      : 0;
  const invoiceTotal = Number(order.invoiceTotal);

  const totalPaid = order.customerPayments.reduce(
    (s, p) => s + Number(p.amount),
    0
  );
  const balanceDue = Math.max(0, invoiceTotal - totalPaid);

  return (
    <div className={styles.page}>
      <div className={styles.toolbar}>
        <Link href={`/orders/${order.id}`} className={styles.backBtn}>
          ← Back to order
        </Link>
        <div className={styles.toolbarRight}>
          <PrintButton label="Print payment receipt" />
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
            <h1 className={styles.docTitle}>Payment Receipt</h1>
            <div className={styles.docNumber}>{order.orderNumber}</div>
            <div className={styles.docDate}>{dateStr}</div>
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
            <div className={styles.infoLabel}>Order summary</div>
            <div className={styles.infoValue}>
              <div>
                <strong>Order:</strong> {order.orderNumber}
              </div>
              <div>
                <strong>Status:</strong> {order.status.replace(/_/g, " ")}
              </div>
              {order.expectedDeliveryDate && (
                <div>
                  <strong>Expected delivery:</strong>{" "}
                  {new Date(order.expectedDeliveryDate).toLocaleDateString(
                    "en-NG",
                    { dateStyle: "medium" }
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Products ordered */}
        <table className={styles.table} style={{ marginBottom: 16 }}>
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
                  <div className={styles.itemName}>
                    {l.productVariant.product.name}
                  </div>
                  <div className={styles.itemSku}>
                    {l.productVariant.sku}
                    {l.productVariant.colour
                      ? ` · ${l.productVariant.colour}`
                      : ""}
                    {l.productVariant.size
                      ? ` · ${l.productVariant.size}`
                      : ""}
                  </div>
                </td>
                <td className={styles.num}>
                  {Number(l.quantity)}{" "}
                  <span style={{ color: "#667085" }}>
                    {l.productVariant.baseUnit}
                  </span>
                </td>
                <td className={styles.num}>
                  {formatNaira(Number(l.sellingUnitPrice))}
                </td>
                <td className={styles.num}>
                  {formatNaira(Number(l.lineTotal))}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        {/* Payment summary */}
        <table className={styles.table} style={{ marginBottom: 16 }}>
          <thead>
            <tr>
              <th>Payment summary</th>
              <th className={styles.num}>Amount</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Product subtotal</td>
              <td className={styles.num}>{formatNaira(productAmount)}</td>
            </tr>
            {deliveryAmount > 0 && (
              <tr>
                <td>Delivery charge</td>
                <td className={styles.num}>{formatNaira(deliveryAmount)}</td>
              </tr>
            )}
            <tr style={{ fontWeight: 600 }}>
              <td>Invoice total</td>
              <td className={styles.num}>{formatNaira(invoiceTotal)}</td>
            </tr>
            <tr>
              <td style={{ color: "var(--color-success-fg)" }}>
                Total paid to date
              </td>
              <td
                className={styles.num}
                style={{ color: "var(--color-success-fg)", fontWeight: 600 }}
              >
                {formatNaira(totalPaid)}
              </td>
            </tr>
            <tr style={{ fontWeight: 700 }}>
              <td
                style={{
                  color:
                    balanceDue > 0.001
                      ? "var(--color-danger-fg)"
                      : "var(--color-success-fg)",
                }}
              >
                Balance due
              </td>
              <td
                className={styles.num}
                style={{
                  color:
                    balanceDue > 0.001
                      ? "var(--color-danger-fg)"
                      : "var(--color-success-fg)",
                }}
              >
                {formatNaira(balanceDue)}
              </td>
            </tr>
          </tbody>
        </table>

        <div className={styles.notesBlock}>
          <div className={styles.notesLabel}>
            Payment history ({order.customerPayments.length} transaction
            {order.customerPayments.length === 1 ? "" : "s"})
          </div>
          {order.customerPayments.length === 0 ? (
            <div style={{ color: "#667085", fontSize: 13 }}>
              No payments recorded yet.
            </div>
          ) : (
            <table
              style={{ width: "100%", fontSize: 12, borderCollapse: "collapse" }}
            >
              <thead>
                <tr>
                  <th
                    style={{
                      textAlign: "left",
                      padding: "6px 0",
                      fontSize: 10,
                      color: "#667085",
                      textTransform: "uppercase",
                      letterSpacing: "0.05em",
                      borderBottom: "1px solid #E5E7EB",
                    }}
                  >
                    Date
                  </th>
                  <th
                    style={{
                      textAlign: "left",
                      padding: "6px 0",
                      fontSize: 10,
                      color: "#667085",
                      textTransform: "uppercase",
                      letterSpacing: "0.05em",
                      borderBottom: "1px solid #E5E7EB",
                    }}
                  >
                    Method
                  </th>
                  <th
                    style={{
                      textAlign: "left",
                      padding: "6px 0",
                      fontSize: 10,
                      color: "#667085",
                      textTransform: "uppercase",
                      letterSpacing: "0.05em",
                      borderBottom: "1px solid #E5E7EB",
                    }}
                  >
                    Reference
                  </th>
                  <th
                    style={{
                      textAlign: "left",
                      padding: "6px 0",
                      fontSize: 10,
                      color: "#667085",
                      textTransform: "uppercase",
                      letterSpacing: "0.05em",
                      borderBottom: "1px solid #E5E7EB",
                    }}
                  >
                    Recorded by
                  </th>
                  <th
                    style={{
                      textAlign: "right",
                      padding: "6px 0",
                      fontSize: 10,
                      color: "#667085",
                      textTransform: "uppercase",
                      letterSpacing: "0.05em",
                      borderBottom: "1px solid #E5E7EB",
                    }}
                  >
                    Amount
                  </th>
                </tr>
              </thead>
              <tbody>
                {order.customerPayments.map((p) => (
                  <tr key={p.id}>
                    <td
                      style={{
                        padding: "6px 0",
                        borderBottom: "1px solid #F3F4F6",
                      }}
                    >
                      {new Date(p.createdAt).toLocaleDateString("en-NG", {
                        dateStyle: "medium",
                      })}
                    </td>
                    <td
                      style={{
                        padding: "6px 0",
                        borderBottom: "1px solid #F3F4F6",
                        textTransform: "capitalize",
                      }}
                    >
                      {p.method}
                    </td>
                    <td
                      style={{
                        padding: "6px 0",
                        borderBottom: "1px solid #F3F4F6",
                        color: "#667085",
                      }}
                    >
                      {p.reference || "—"}
                    </td>
                    <td
                      style={{
                        padding: "6px 0",
                        borderBottom: "1px solid #F3F4F6",
                        color: "#667085",
                        fontSize: 11,
                      }}
                    >
                      {p.receivedByUser.name}
                    </td>
                    <td
                      style={{
                        padding: "6px 0",
                        borderBottom: "1px solid #F3F4F6",
                        textAlign: "right",
                        fontVariantNumeric: "tabular-nums",
                      }}
                    >
                      {formatNaira(Number(p.amount))}
                    </td>
                  </tr>
                ))}
                <tr>
                  <td
                    colSpan={4}
                    style={{
                      padding: "8px 0",
                      fontWeight: 700,
                      borderTop: "2px solid #111827",
                    }}
                  >
                    Total
                  </td>
                  <td
                    style={{
                      padding: "8px 0",
                      fontWeight: 700,
                      textAlign: "right",
                      fontVariantNumeric: "tabular-nums",
                      borderTop: "2px solid #111827",
                    }}
                  >
                    {formatNaira(totalPaid)}
                  </td>
                </tr>
              </tbody>
            </table>
          )}
        </div>

        <div className={styles.signatureBlock}>
          <div>
            <div className={styles.signatureLine}>Received by</div>
          </div>
          <div>
            <div className={styles.signatureLine}>Customer signature</div>
          </div>
        </div>

        <div className={styles.footer}>
          This is a system-generated payment receipt. Please retain for your
          records.
        </div>
      </div>
    </div>
  );
}
