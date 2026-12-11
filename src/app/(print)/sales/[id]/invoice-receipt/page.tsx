import { notFound } from "next/navigation";
import Link from "next/link";
import { prisma } from "@/lib/db";
import { getAuthContext } from "@/lib/rbac";
import { redirect } from "next/navigation";
import PrintButton from "../receipt/print-button";
import styles from "./invoice-receipt.module.css";

export default async function InvoiceReceiptPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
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
            select: {
              sku: true,
              colour: true,
              size: true,
              design: true,
              baseUnit: true,
              product: { select: { name: true } },
            },
          },
        },
      },
    },
  });
  if (!sale) notFound();

  // Access check
  if (!ctx.locationIds.includes(sale.locationId) && !ctx.permissions.has("sales.view")) {
    notFound();
  }

  const dateStr = new Date(sale.createdAt).toLocaleString("en-NG", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });

  // SaleLine.quantity is in PIECES for piece-tracked variants, base units
  // (cartons) for legacy. Don't sum them together — split by unit family.
  const totalPieces = sale.lines
    .filter((l) => l.piecesPerCartonSnap != null)
    .reduce((s, l) => s + Number(l.quantity), 0);
  const totalLegacyUnits = sale.lines
    .filter((l) => l.piecesPerCartonSnap == null)
    .reduce((s, l) => s + Number(l.quantity), 0);

  return (
    <div className={styles.page}>
      <div className={styles.toolbar}>
        <Link href={`/sales/${sale.id}/receipt`} className={styles.backLink}>
          ← Back to payment receipt
        </Link>
        <div className={styles.toolbarActions}>
          <PrintButton label="Print invoice receipt" />
        </div>
      </div>

      <div className={styles.receipt}>
        <div className={styles.header}>
          <div className={styles.businessName}>{sale.business.name}</div>
          <div className={styles.branchLine}>
            {sale.location.name} ({sale.location.code})
          </div>
          {sale.location.address && (
            <div className={styles.branchLine}>{sale.location.address}</div>
          )}
          <div>
            <div className={styles.docTitle}>Invoice Receipt</div>
          </div>
        </div>

        <div className={styles.divider} />

        <div className={styles.metaGrid}>
          <div>
            <div className={styles.metaLabel}>Invoice #</div>
            <div className={styles.metaValue}>{sale.invoiceNumber}</div>
          </div>
          <div>
            <div className={styles.metaLabel}>Date</div>
            <div className={styles.metaValue}>{dateStr}</div>
          </div>
          <div>
            <div className={styles.metaLabel}>Sales Rep</div>
            <div className={styles.metaValue}>{sale.cashier.name}</div>
          </div>
          <div>
            <div className={styles.metaLabel}>
              {sale.customer ? "Customer" : "Sale Type"}
            </div>
            <div className={styles.metaValue}>
              {sale.customer?.name ?? "Walk-in"}
            </div>
          </div>
        </div>

        <div className={styles.divider} />

        <table className={styles.items}>
          <thead>
            <tr>
              <th>Item</th>
              <th className={styles.num} style={{ width: 100 }}>Quantity</th>
            </tr>
          </thead>
          <tbody>
            {sale.lines.map((l) => {
              const variantLabel = [
                l.productVariant.colour,
                l.productVariant.size,
                l.productVariant.design,
              ]
                .filter(Boolean)
                .join(" · ");
              return (
                <tr key={l.id}>
                  <td>
                    <div className={styles.itemName}>
                      {l.productVariant.product.name}
                    </div>
                    <div className={styles.itemSku}>
                      {l.productVariant.sku}
                      {variantLabel ? ` · ${variantLabel}` : ""}
                    </div>
                  </td>
                  <td className={styles.num}>
                    {l.piecesPerCartonSnap != null ? (
                      <>
                        <div className={styles.qtyValue}>
                          {l.soldCartons ?? 0} ctn{l.soldPieces ? ` + ${l.soldPieces} pcs` : ""}
                        </div>
                        <div className={styles.qtyUnit}>
                          (of {l.piecesPerCartonSnap}/ctn)
                        </div>
                      </>
                    ) : (
                      <>
                        <div className={styles.qtyValue}>{Number(l.quantity)}</div>
                        <div className={styles.qtyUnit}>{l.productVariant.baseUnit}</div>
                      </>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>

        <div className={styles.totalItems}>
          {totalPieces > 0 && (
            <>
              Total pieces: <strong>{totalPieces}</strong>
              {totalLegacyUnits > 0 ? " · " : ""}
            </>
          )}
          {totalLegacyUnits > 0 && (
            <>
              Total units: <strong>{totalLegacyUnits}</strong>
            </>
          )}
          {totalPieces === 0 && totalLegacyUnits === 0 && (
            <>
              Total items: <strong>0</strong>
            </>
          )}
        </div>

        <div className={styles.divider} />

        <div className={styles.signatures}>
          <div className={styles.signatureBlock}>
            <div className={styles.signatureSpace} />
            <div className={styles.signatureLine}>Sales Rep</div>
          </div>
          <div className={styles.signatureBlock}>
            <div className={styles.signatureSpace} />
            <div className={styles.signatureLine}>Customer</div>
          </div>
          <div className={styles.signatureBlock}>
            <div className={styles.signatureSpace} />
            <div className={styles.signatureLine}>Storekeeper</div>
          </div>
        </div>

        <div className={styles.footer}>
          This document authorises release of the items listed above.
          <br />
          Retain for records — not a tax invoice.
        </div>
      </div>
    </div>
  );
}
