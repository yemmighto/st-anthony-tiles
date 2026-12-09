import { notFound } from "next/navigation";
import Link from "next/link";
import { prisma } from "@/lib/db";
import { getAuthContext } from "@/lib/rbac";
import { redirect } from "next/navigation";
import { formatNaira } from "@/lib/utils";
import PrintButton from "./print-button";
import ReverseButton from "./reverse-button";
import styles from "./receipt.module.css";

export default async function ReceiptPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await getAuthContext();
  if (!ctx) redirect("/login");

  const { id } = await params;

  const sale = await prisma.sale.findFirst({
    where: { id, businessId: ctx.session.businessId },
    include: {
      business: true,
      location: true,
      cashier: { select: { name: true } },
      customer: { select: { name: true, phone: true } },
      lines: {
        include: {
          productVariant: {
            select: { sku: true, baseUnit: true, product: { select: { name: true } } },
          },
        },
      },
      payments: true,
    },
  });
  if (!sale) notFound();

  // Access check: allow if user can access this branch OR has any sales.view permission
  if (!ctx.locationIds.includes(sale.locationId) && !ctx.permissions.has("sales.view")) {
    notFound();
  }

  const dateStr = new Date(sale.createdAt).toLocaleString("en-NG", {
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit",
  });

  const canReverse =
    sale.status === "finalized" &&
    ctx.locationIds.includes(sale.locationId) &&
    ctx.permissions.has("sales.reverse");

  return (
    <div className={styles.page}>
      <div className={styles.toolbar}>
        <Link href="/pos" className={styles.backLink}>← New sale</Link>
        <div className={styles.toolbarActions}>
          <Link href="/sales" className={styles.backLink}>Sales list</Link>
          <Link
            href={`/sales/${sale.id}/invoice-receipt`}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              background: "white",
              color: "var(--color-primary)",
              border: "1px solid var(--color-primary)",
              padding: "8px 14px",
              borderRadius: 8,
              fontSize: 13,
              fontWeight: 600,
              textDecoration: "none",
              whiteSpace: "nowrap",
            }}
          >
            Print invoice receipt
          </Link>
          <PrintButton />
          {canReverse && (
            <ReverseButton
              saleId={sale.id}
              invoiceNumber={sale.invoiceNumber}
            />
          )}
        </div>
      </div>

      <div className={styles.receipt} id="receipt">
        {sale.status === "reversed" && (
          <div
            style={{
              background: "#FEE2E2",
              color: "#991B1B",
              padding: "12px 16px",
              borderRadius: 10,
              fontSize: 13,
              fontWeight: 600,
              marginBottom: 20,
              textAlign: "center",
              border: "1px solid #FCA5A5",
            }}
          >
            ⚠️ THIS SALE HAS BEEN REVERSED — NOT A VALID RECEIPT
          </div>
        )}
        <div className={styles.header}>
          <div className={styles.businessName}>{sale.business.name}</div>
          <div className={styles.branchLine}>
            {sale.location.name} ({sale.location.code})
          </div>
          {sale.location.address && (
            <div className={styles.branchLine}>{sale.location.address}</div>
          )}
        </div>

        <div className={styles.divider} />

        <div className={styles.metaGrid}>
          <div>
            <div className={styles.metaLabel}>Receipt</div>
            <div className={styles.metaValue}>{sale.invoiceNumber}</div>
          </div>
          <div>
            <div className={styles.metaLabel}>Date</div>
            <div className={styles.metaValue}>{dateStr}</div>
          </div>
          <div>
            <div className={styles.metaLabel}>Cashier</div>
            <div className={styles.metaValue}>{sale.cashier.name}</div>
          </div>
          {sale.customer && (
            <div>
              <div className={styles.metaLabel}>Customer</div>
              <div className={styles.metaValue}>{sale.customer.name}</div>
            </div>
          )}
        </div>

        <div className={styles.divider} />

        <table className={styles.items}>
          <thead>
            <tr>
              <th>Item</th>
              <th className={styles.num}>Qty</th>
              <th className={styles.num}>Unit</th>
              <th className={styles.num}>Total</th>
            </tr>
          </thead>
          <tbody>
            {sale.lines.map((l) => (
              <tr key={l.id}>
                <td>
                  <div className={styles.itemName}>{l.productVariant.product.name}</div>
                  <div className={styles.itemSku}>{l.productVariant.sku}</div>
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
                      {Number(l.quantity)} {l.productVariant.baseUnit}
                    </>
                  )}
                </td>
                <td className={styles.num}>{formatNaira(Number(l.unitPrice))}</td>
                <td className={styles.num}>{formatNaira(Number(l.lineTotal))}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className={styles.divider} />

        <div className={styles.totalsBlock}>
          <div className={styles.totalRow}>
            <span>Subtotal</span>
            <strong>{formatNaira(Number(sale.subtotal))}</strong>
          </div>
          {Number(sale.discountTotal) > 0 && (
            <div className={styles.totalRow}>
              <span>Discount</span>
              <strong>−{formatNaira(Number(sale.discountTotal))}</strong>
            </div>
          )}
          <div className={`${styles.totalRow} ${styles.totalGrand}`}>
            <span>Total</span>
            <strong>{formatNaira(Number(sale.total))}</strong>
          </div>
        </div>

        <div className={styles.divider} />

        <div className={styles.totalsBlock}>
          <div className={styles.metaLabel} style={{ marginBottom: 6 }}>Payments</div>
          {sale.payments.map((p) => (
            <div key={p.id} className={styles.totalRow}>
              <span>{p.method}{p.reference ? ` · ${p.reference}` : ""}</span>
              <strong>{formatNaira(Number(p.amount))}</strong>
            </div>
          ))}
          <div className={styles.totalRow}>
            <span>Paid</span>
            <strong>{formatNaira(Number(sale.paidTotal))}</strong>
          </div>
          {Number(sale.balanceDue) > 0 && (
            <div className={`${styles.totalRow} ${styles.totalGrand}`} style={{ color: "var(--color-danger-fg)" }}>
              <span>Balance due</span>
              <strong>{formatNaira(Number(sale.balanceDue))}</strong>
            </div>
          )}
        </div>

        {sale.notes && (
          <>
            <div className={styles.divider} />
            <div className={styles.notesBlock}>
              <div className={styles.metaLabel}>Notes</div>
              <div>{sale.notes}</div>
            </div>
          </>
        )}

        <div className={styles.divider} />

        <div className={styles.footer}>
          <div>Thank you for your business.</div>
          <div className={styles.footerSmall}>Returns accepted within 7 days with receipt.</div>
        </div>
      </div>
    </div>
  );
}
