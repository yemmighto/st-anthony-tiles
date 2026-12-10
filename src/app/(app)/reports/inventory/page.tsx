import Link from "next/link";
import { prisma } from "@/lib/db";
import { requirePagePermission } from "@/lib/rbac-server";
import { getInventoryValuation } from "@/lib/reports";
import { formatNaira } from "@/lib/utils";
import { formatStock } from "@/lib/stock-format";
import styles from "../reports.module.css";
import ExportTableButton from "@/components/ExportTableButton";

export default async function InventoryValuationPage({
  searchParams,
}: {
  searchParams: Promise<{ locationId?: string }>;
}) {
  const ctx = await requirePagePermission("reports.view");
  const sp = await searchParams;

  const locationFilter =
    sp.locationId && ctx.locationIds.includes(sp.locationId)
      ? [sp.locationId]
      : ctx.locationIds;

  const [valuation, locations] = await Promise.all([
    getInventoryValuation(prisma, ctx.session.businessId, locationFilter),
    prisma.location.findMany({
      where: { businessId: ctx.session.businessId, id: { in: ctx.locationIds } },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
  ]);

  return (
    <div className={styles.reportPage}>
      <div className={styles.reportHeader}>
        <div>
          <Link href="/reports" className={styles.back}>← Reports</Link>
          <h1 className={styles.title}>Inventory valuation</h1>
          <p className={styles.subtitle}>
            {valuation.rows.length} stock row{valuation.rows.length === 1 ? "" : "s"} ·{" "}
            {locationFilter.length} branch{locationFilter.length === 1 ? "" : "es"}
          </p>
        </div>
        <ExportTableButton tableId="inventory" filename="inventory-valuation" />
      </div>

      <form method="get" className={styles.filters}>
        <select className={styles.select} name="locationId" defaultValue={sp.locationId || ""}>
          <option value="">All branches</option>
          {locations.map((l) => (
            <option key={l.id} value={l.id}>{l.name}</option>
          ))}
        </select>
        <button type="submit" className={styles.primaryBtn}>Apply</button>
      </form>

      <div className={styles.kpis}>
        <div className={styles.kpi}>
          <div className={styles.kpiLabel}>Total stock value</div>
          <div className={styles.kpiValue}>{formatNaira(valuation.totalValue)}</div>
        </div>
        <div className={styles.kpi}>
          <div className={styles.kpiLabel}>Distinct variants</div>
          <div className={styles.kpiValue}>{valuation.rows.length}</div>
        </div>
        {valuation.pieceTrackedPieces > 0 && (
          <div className={styles.kpi}>
            <div className={styles.kpiLabel}>Pieces on hand (piece-tracked)</div>
            <div className={styles.kpiValue}>
              {valuation.pieceTrackedPieces.toLocaleString()}
            </div>
          </div>
        )}
        {valuation.legacyUnits > 0 && (
          <div className={styles.kpi}>
            <div className={styles.kpiLabel}>Units on hand (legacy)</div>
            <div className={styles.kpiValue}>
              {valuation.legacyUnits.toLocaleString()}
            </div>
          </div>
        )}
      </div>

      {valuation.rows.length === 0 ? (
        <div className={styles.emptyState}>No stock records in this scope.</div>
      ) : (
        <table className={styles.table} data-export-table="inventory">
          <thead>
            <tr>
              <th>Branch</th>
              <th>Product</th>
              <th>SKU</th>
              <th className={styles.num}>On hand</th>
              <th className={styles.num}>Avg cost</th>
              <th className={styles.num}>Value</th>
            </tr>
          </thead>
          <tbody>
            {valuation.rows.map((r) => (
              <tr key={`${r.locationId}:${r.variantId}`}>
                <td>{r.locationName}</td>
                <td>{r.productName}</td>
                <td className={styles.muted} style={{ fontFamily: "ui-monospace, monospace", fontSize: 12 }}>
                  {r.sku}
                </td>
                <td className={styles.num}>
                  {formatStock(r.onHand, r.piecesPerCarton, r.baseUnit)}
                </td>
                <td className={styles.num}>
                  {formatNaira(r.averageCost)}
                  <span className={styles.muted} style={{ fontSize: 11 }}>
                    {r.piecesPerCarton != null ? " /pc" : ` /${r.baseUnit}`}
                  </span>
                </td>
                <td className={styles.num}><strong>{formatNaira(r.value)}</strong></td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr style={{ background: "var(--color-surface-alt)", fontWeight: 700 }}>
              <td colSpan={5}>Total</td>
              <td className={styles.num}>{formatNaira(valuation.totalValue)}</td>
            </tr>
          </tfoot>
        </table>
      )}
    </div>
  );
}
