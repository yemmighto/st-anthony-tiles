import { notFound } from "next/navigation";
import Link from "next/link";
import { prisma } from "@/lib/db";
import { getAuthContext } from "@/lib/rbac";
import { redirect } from "next/navigation";
import PrintButton from "../_shared/print-button";
import styles from "../_shared/order-print.module.css";

export default async function DeliveryNotePage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await getAuthContext();
  if (!ctx) redirect("/login");

  const { id } = await params;

  const order = await prisma.order.findFirst({
    where: { id, businessId: ctx.session.businessId },
    include: {
      business: true,
      customer: true,
      deliveries: { orderBy: { createdAt: "desc" } },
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

  const delivery = order.deliveries[0];
  if (!delivery) notFound();

  const dateStr = delivery.deliveredAt
    ? new Date(delivery.deliveredAt).toLocaleDateString("en-NG", {
        year: "numeric",
        month: "long",
        day: "numeric",
      })
    : "—";

  return (
    <div className={styles.page}>
      <div className={styles.toolbar}>
        <Link href={`/orders/${order.id}`} className={styles.backBtn}>
          ← Back to order
        </Link>
        <div className={styles.toolbarRight}>
          <PrintButton label="Print delivery note" />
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
            <h1 className={styles.docTitle}>Delivery Note</h1>
            <div className={styles.docNumber}>{delivery.deliveryNumber}</div>
            <div className={styles.docDate}>{dateStr}</div>
            <div style={{ marginTop: 8 }}>
              <span className={`${styles.badge} ${styles.badgeDelivery}`}>Not a tax invoice</span>
            </div>
          </div>
        </div>

        <div className={styles.infoGrid}>
          <div className={styles.infoBlock}>
            <div className={styles.infoLabel}>Deliver to</div>
            <div className={styles.infoValue}>
              <strong>{order.customer.name}</strong>
              {order.customer.phone && <div>{order.customer.phone}</div>}
              {delivery.destinationState && <div>State: {delivery.destinationState}</div>}
              {delivery.destinationAddress && <div>{delivery.destinationAddress}</div>}
            </div>
          </div>
          <div className={styles.infoBlock}>
            <div className={styles.infoLabel}>Delivery details</div>
            <div className={styles.infoValue}>
              <div><strong>Order:</strong> {order.orderNumber}</div>
              {delivery.deliveredBy && (
                <div>
                  <strong>Driver:</strong> {delivery.deliveredBy}
                  {delivery.deliveredByPhone ? ` · ${delivery.deliveredByPhone}` : ""}
                </div>
              )}
            </div>
          </div>
        </div>

        <table className={styles.table}>
          <thead>
            <tr>
              <th>Item</th>
              <th className={styles.num}>Quantity</th>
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
              </tr>
            ))}
          </tbody>
        </table>

        {delivery.proofNotes && (
          <div className={styles.notesBlock}>
            <div className={styles.notesLabel}>Delivery notes</div>
            <div style={{ whiteSpace: "pre-wrap" }}>{delivery.proofNotes}</div>
          </div>
        )}

        <div className={styles.signatureBlock}>
          <div>
            <div className={styles.signatureLine}>Dispatched by</div>
          </div>
          <div>
            <div className={styles.signatureLine}>Received by (customer signature)</div>
          </div>
        </div>

        <div className={styles.footer}>
          Goods listed above have been delivered in good condition. Please retain this delivery note for your records.
        </div>
      </div>
    </div>
  );
}
