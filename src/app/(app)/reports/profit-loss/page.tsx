import Link from "next/link";
import { prisma } from "@/lib/db";
import { requirePagePermission } from "@/lib/rbac-server";
import { getProfitAndLoss, monthRange } from "@/lib/reports";
import { formatNaira } from "@/lib/utils";
import styles from "../reports.module.css";
import ExportTableButton from "@/components/ExportTableButton";

export default async function ProfitLossPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string; locationId?: string }>;
}) {
  const ctx = await requirePagePermission("reports.profit.view");
  const sp = await searchParams;

  const defaultRange = monthRange();
  const from = sp.from ? new Date(sp.from) : defaultRange.from;
  const to = sp.to ? new Date(sp.to + "T23:59:59") : defaultRange.to;
  const range = { from, to };

  const locationFilter =
    sp.locationId && ctx.locationIds.includes(sp.locationId)
      ? [sp.locationId]
      : ctx.locationIds;

  const [pnl, locations] = await Promise.all([
    getProfitAndLoss(prisma, ctx.session.businessId, locationFilter, range),
    prisma.location.findMany({
      where: { businessId: ctx.session.businessId, id: { in: ctx.locationIds } },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
  ]);

  const fromStr = from.toISOString().slice(0, 10);
  const toStr = to.toISOString().slice(0, 10);

  return (
    <div className={styles.reportPage}>
      <div className={styles.reportHeader}>
        <div>
          <Link href="/reports" className={styles.back}>← Reports</Link>
          <h1 className={styles.title}>Profit &amp; loss</h1>
          <p className={styles.subtitle}>
            {fromStr} to {toStr} · {locationFilter.length} branch
            {locationFilter.length === 1 ? "" : "es"}
          </p>
        </div>
        <ExportTableButton tableId="pnl" filename="profit-and-loss" />
      </div>

      {!pnl.hasCostData && (
        <div className={styles.warn}>
          ⚠️ Some sale lines are missing cost data (entered before costing was configured).
          Gross profit is <strong>understated</strong> for those transactions. Treat figures as incomplete.
        </div>
      )}

      <form method="get" className={styles.filters}>
        <label className={styles.muted}>From</label>
        <input className={styles.input} type="date" name="from" defaultValue={fromStr} />
        <label className={styles.muted}>To</label>
        <input className={styles.input} type="date" name="to" defaultValue={toStr} />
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
          <div className={styles.kpiLabel}>Net sales</div>
          <div className={styles.kpiValue}>{formatNaira(pnl.netSales)}</div>
        </div>
        <div className={styles.kpi}>
          <div className={styles.kpiLabel}>Gross profit</div>
          <div className={`${styles.kpiValue} ${pnl.grossProfit >= 0 ? styles.kpiSuccess : styles.kpiDanger}`}>
            {formatNaira(pnl.grossProfit)}
          </div>
        </div>
        <div className={styles.kpi}>
          <div className={styles.kpiLabel}>Operating expenses</div>
          <div className={styles.kpiValue}>{formatNaira(pnl.opex)}</div>
        </div>
        <div className={styles.kpi}>
          <div className={styles.kpiLabel}>Operating profit</div>
          <div className={`${styles.kpiValue} ${pnl.operatingProfit >= 0 ? styles.kpiSuccess : styles.kpiDanger}`}>
            {formatNaira(pnl.operatingProfit)}
          </div>
        </div>
      </div>

      {/* Visible P&L structure */}
      <div className={styles.pnl}>
        <div className={styles.pnlRow}>
          <span>Gross sales</span>
          <strong>{formatNaira(pnl.grossSales)}</strong>
        </div>
        <div className={styles.pnlRow}>
          <span className={styles.pnlIndent}>Less: discounts</span>
          <strong>−{formatNaira(pnl.discounts)}</strong>
        </div>
        <div className={`${styles.pnlRow} ${styles.pnlHeader}`}>
          <span>Net sales</span>
          <strong>{formatNaira(pnl.netSales)}</strong>
        </div>
        <div className={styles.pnlRow}>
          <span className={styles.pnlIndent}>Cost of goods sold</span>
          <strong>−{formatNaira(pnl.cogs)}</strong>
        </div>
        <div className={`${styles.pnlRow} ${styles.pnlHeader}`}>
          <span>Gross profit</span>
          <strong>{formatNaira(pnl.grossProfit)}</strong>
        </div>
        <div className={styles.pnlRow}>
          <span>Operating expenses</span>
          <strong>−{formatNaira(pnl.opex)}</strong>
        </div>
        {pnl.opexByCategory.map((c) => (
          <div key={c.categoryName} className={styles.pnlRow}>
            <span className={styles.pnlIndent}>{c.categoryName}</span>
            <strong>{formatNaira(c.amount)}</strong>
          </div>
        ))}
        <div className={`${styles.pnlRow} ${styles.pnlTotal}`}>
          <span>Operating profit / (loss)</span>
          <strong style={{ color: pnl.operatingProfit >= 0 ? "var(--color-success-fg)" : "var(--color-danger-fg)" }}>
            {formatNaira(pnl.operatingProfit)}
          </strong>
        </div>
      </div>

      {/* Hidden table for CSV export */}
      <table
        data-export-table="pnl"
        style={{ position: "absolute", left: -99999, width: 1, height: 1, opacity: 0 }}
        aria-hidden="true"
      >
        <thead>
          <tr>
            <th>Line item</th>
            <th>Amount (₦)</th>
          </tr>
        </thead>
        <tbody>
          <tr><td>Gross sales</td><td>{pnl.grossSales.toFixed(2)}</td></tr>
          <tr><td>Less: discounts</td><td>−{pnl.discounts.toFixed(2)}</td></tr>
          <tr><td>Net sales</td><td>{pnl.netSales.toFixed(2)}</td></tr>
          <tr><td>Cost of goods sold</td><td>−{pnl.cogs.toFixed(2)}</td></tr>
          <tr><td>Gross profit</td><td>{pnl.grossProfit.toFixed(2)}</td></tr>
          <tr><td>Operating expenses</td><td>−{pnl.opex.toFixed(2)}</td></tr>
          {pnl.opexByCategory.map((c) => (
            <tr key={c.categoryName}>
              <td>{c.categoryName}</td>
              <td>−{c.amount.toFixed(2)}</td>
            </tr>
          ))}
          <tr><td>Operating profit / (loss)</td><td>{pnl.operatingProfit.toFixed(2)}</td></tr>
        </tbody>
      </table>

      <div className={styles.muted} style={{ marginTop: 12, fontSize: 12 }}>
        Based on {pnl.salesCount} finalized sale{pnl.salesCount === 1 ? "" : "s"} in this period.
      </div>
    </div>
  );
}
