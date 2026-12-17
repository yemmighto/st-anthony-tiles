import Link from "next/link";
import { prisma } from "@/lib/db";
import { requirePagePermission } from "@/lib/rbac-server";
import { formatNaira } from "@/lib/utils";
import { formatStock } from "@/lib/stock-format";
import styles from "../reports.module.css";

export default async function InTransitReportPage() {
  const ctx = await requirePagePermission("inventory.view");

  // Load every open transfer (dispatched or partially received)
  // that involves a branch the user can access
  const transfers = await prisma.stockTransfer.findMany({
    where: {
      businessId: ctx.session.businessId,
      status: { in: ["dispatched", "partially_received"] },
      OR: [
        { sourceLocationId: { in: ctx.locationIds } },
        { destinationLocationId: { in: ctx.locationIds } },
      ],
    },
    include: {
      sourceLocation: { select: { id: true, name: true, code: true } },
      destinationLocation: { select: { id: true, name: true, code: true } },
      dispatchedByUser: { select: { name: true } },
      lines: {
        include: {
          productVariant: {
            select: {
              sku: true,
              baseUnit: true,
              piecesPerCarton: true,
              product: { select: { name: true } },
            },
          },
        },
      },
    },
    orderBy: { dispatchedAt: "asc" },
  });

  // Compute per-line outstanding and roll up totals
  const now = Date.now();
  const rows: {
    transferId: string;
    transferNumber: string;
    sourceName: string;
    sourceCode: string;
    destinationName: string;
    destinationCode: string;
    dispatchedAt: Date | null;
    dispatchedBy: string;
    daysInTransit: number;
    status: string;
    productName: string;
    sku: string;
    baseUnit: string;
    piecesPerCarton: number | null;
    dispatchedQty: number;
    receivedQty: number;
    outstandingQty: number;
  }[] = [];

  for (const t of transfers) {
    const dispatchedAt = t.dispatchedAt;
    const daysInTransit = dispatchedAt
      ? Math.floor((now - dispatchedAt.getTime()) / (1000 * 60 * 60 * 24))
      : 0;

    for (const l of t.lines) {
      const dispatched = Number(l.dispatchedQty);
      const received = Number(l.receivedQty);
      const outstanding = dispatched - received;
      if (outstanding <= 0.001) continue;

      rows.push({
        transferId: t.id,
        transferNumber: t.transferNumber,
        sourceName: t.sourceLocation.name,
        sourceCode: t.sourceLocation.code,
        destinationName: t.destinationLocation.name,
        destinationCode: t.destinationLocation.code,
        dispatchedAt,
        dispatchedBy: t.dispatchedByUser?.name ?? "—",
        daysInTransit,
        status: t.status,
        productName: l.productVariant.product.name,
        sku: l.productVariant.sku,
        baseUnit: l.productVariant.baseUnit,
        piecesPerCarton: l.productVariant.piecesPerCarton,
        dispatchedQty: dispatched,
        receivedQty: received,
        outstandingQty: outstanding,
      });
    }
  }

  // Aggregates — pieces and cartons can't be summed together.
  // Split by unit family; the KPI cards below render each when > 0.
  const totalPiecesOutstanding = rows
    .filter((r) => r.piecesPerCarton != null)
    .reduce((s, r) => s + r.outstandingQty, 0);
  const totalLegacyOutstanding = rows
    .filter((r) => r.piecesPerCarton == null)
    .reduce((s, r) => s + r.outstandingQty, 0);
  const uniqueTransfers = new Set(rows.map((r) => r.transferId)).size;

  // Aging buckets
  const bucket0to3 = rows.filter((r) => r.daysInTransit <= 3).length;
  const bucket4to7 = rows.filter((r) => r.daysInTransit > 3 && r.daysInTransit <= 7).length;
  const bucketOver7 = rows.filter((r) => r.daysInTransit > 7).length;

  return (
    <div className={styles.reportPage}>
      <div className={styles.reportHeader}>
        <div>
          <Link href="/reports" className={styles.back}>
            ← Reports
          </Link>
          <h1 className={styles.title}>In-transit stock</h1>
          <p className={styles.subtitle}>
            Stock dispatched between branches but not yet fully received
          </p>
        </div>
      </div>

      {rows.length === 0 ? (
        <div className={styles.emptyState}>
          No stock in transit. Every transfer has been fully received. 🎉
        </div>
      ) : (
        <>
          <div className={styles.kpis}>
            <div className={styles.kpi}>
              <div className={styles.kpiLabel}>Open transfers</div>
              <div className={styles.kpiValue}>{uniqueTransfers}</div>
            </div>
            {totalPiecesOutstanding > 0 && (
              <div className={styles.kpi}>
                <div className={styles.kpiLabel}>Pieces in transit</div>
                <div className={styles.kpiValue}>
                  {totalPiecesOutstanding.toLocaleString()}
                </div>
              </div>
            )}
            {totalLegacyOutstanding > 0 && (
              <div className={styles.kpi}>
                <div className={styles.kpiLabel}>Units in transit</div>
                <div className={styles.kpiValue}>
                  {totalLegacyOutstanding.toLocaleString()}
                </div>
              </div>
            )}
            <div className={styles.kpi}>
              <div className={styles.kpiLabel}>0–3 days</div>
              <div className={styles.kpiValue}>{bucket0to3}</div>
            </div>
            <div className={styles.kpi}>
              <div className={styles.kpiLabel}>4–7 days</div>
              <div className={styles.kpiValue}>{bucket4to7}</div>
            </div>
            <div
              className={styles.kpi}
              style={{
                background: bucketOver7 > 0 ? "var(--color-danger-bg)" : undefined,
              }}
            >
              <div className={styles.kpiLabel}>Over 7 days</div>
              <div
                className={styles.kpiValue}
                style={{
                  color:
                    bucketOver7 > 0 ? "var(--color-danger-fg)" : undefined,
                }}
              >
                {bucketOver7}
              </div>
            </div>
          </div>

          {bucketOver7 > 0 && (
            <div
              style={{
                background: "var(--color-warning-bg)",
                color: "var(--color-warning-fg)",
                padding: 12,
                borderRadius: 10,
                fontSize: 13,
                marginBottom: 16,
              }}
            >
              ⚠️ {bucketOver7} line{bucketOver7 === 1 ? "" : "s"} have been in
              transit for more than 7 days. Investigate missing receipts or open
              discrepancies on those transfers.
            </div>
          )}

          <table className={styles.table} data-export-table="in-transit">
            <thead>
              <tr>
                <th>Days</th>
                <th>Transfer</th>
                <th>From</th>
                <th>To</th>
                <th>Product</th>
                <th className={styles.num}>Dispatched</th>
                <th className={styles.num}>Received</th>
                <th className={styles.num}>Outstanding</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => {
                const overdue = r.daysInTransit > 7;
                return (
                  <tr key={`${r.transferId}:${i}`}>
                    <td
                      className={styles.num}
                      style={{
                        color: overdue ? "var(--color-danger-fg)" : undefined,
                        fontWeight: overdue ? 600 : undefined,
                      }}
                    >
                      {r.daysInTransit}
                    </td>
                    <td>
                      <Link
                        href={`/transfers/${r.transferId}`}
                        className={styles.link}
                      >
                        {r.transferNumber}
                      </Link>
                      {r.dispatchedAt && (
                        <div className={styles.muted}>
                          {r.dispatchedAt.toLocaleDateString("en-NG", {
                            dateStyle: "medium",
                          })}
                        </div>
                      )}
                    </td>
                    <td>
                      {r.sourceName}
                      <div className={styles.muted}>{r.sourceCode}</div>
                    </td>
                    <td>
                      {r.destinationName}
                      <div className={styles.muted}>{r.destinationCode}</div>
                    </td>
                    <td>
                      {r.productName}
                      <div className={styles.muted}>
                        <span
                          style={{
                            fontFamily: "ui-monospace, monospace",
                            fontSize: 11,
                          }}
                        >
                          {r.sku}
                        </span>{" "}
                        · {r.baseUnit}
                      </div>
                    </td>
                    <td className={styles.num}>
                      {formatStock(r.dispatchedQty, r.piecesPerCarton, r.baseUnit)}
                    </td>
                    <td className={styles.num}>
                      {formatStock(r.receivedQty, r.piecesPerCarton, r.baseUnit)}
                    </td>
                    <td
                      className={styles.num}
                      style={{ fontWeight: 600 }}
                    >
                      {formatStock(r.outstandingQty, r.piecesPerCarton, r.baseUnit)}
                    </td>
                    <td>
                      <span
                        className={styles.muted}
                        style={{ fontSize: 11 }}
                      >
                        {r.status.replace(/_/g, " ")}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          <div
            className={styles.muted}
            style={{ marginTop: 12, fontSize: 12 }}
          >
            Sorted by dispatch date (oldest first). Only transfers involving
            your branches are shown.
          </div>
        </>
      )}
    </div>
  );
}
