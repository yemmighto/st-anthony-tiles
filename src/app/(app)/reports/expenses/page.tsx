import Link from "next/link";
import { prisma } from "@/lib/db";
import { requirePagePermission } from "@/lib/rbac-server";
import { getExpensesSummary, lastNDaysRange } from "@/lib/reports";
import { formatNaira } from "@/lib/utils";
import styles from "../reports.module.css";
import ExportTableButton from "@/components/ExportTableButton";

export default async function ExpenseReportPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string }>;
}) {
  const ctx = await requirePagePermission("reports.view");
  const sp = await searchParams;

  const defaultRange = lastNDaysRange(30);
  const from = sp.from ? new Date(sp.from) : defaultRange.from;
  const to = sp.to ? new Date(sp.to + "T23:59:59") : defaultRange.to;
  const range = { from, to };

  const summary = await getExpensesSummary(
    prisma,
    ctx.session.businessId,
    ctx.locationIds,
    range
  );

  const fromStr = from.toISOString().slice(0, 10);
  const toStr = to.toISOString().slice(0, 10);

  return (
    <div className={styles.reportPage}>
      <div className={styles.reportHeader}>
        <div>
          <Link href="/reports" className={styles.back}>← Reports</Link>
          <h1 className={styles.title}>Expense report</h1>
          <p className={styles.subtitle}>
            {fromStr} to {toStr} · approved expenses only
          </p>
        </div>
        <ExportTableButton tableId="expenses" filename="expense-report" />
      </div>

      <form method="get" className={styles.filters}>
        <label className={styles.muted}>From</label>
        <input className={styles.input} type="date" name="from" defaultValue={fromStr} />
        <label className={styles.muted}>To</label>
        <input className={styles.input} type="date" name="to" defaultValue={toStr} />
        <button type="submit" className={styles.primaryBtn}>Apply</button>
      </form>

      <div className={styles.kpis}>
        <div className={styles.kpi}>
          <div className={styles.kpiLabel}>Total expenses</div>
          <div className={styles.kpiValue}>{formatNaira(summary.total)}</div>
        </div>
        <div className={styles.kpi}>
          <div className={styles.kpiLabel}>Entries</div>
          <div className={styles.kpiValue}>{summary.count}</div>
        </div>
        <div className={styles.kpi}>
          <div className={styles.kpiLabel}>Categories</div>
          <div className={styles.kpiValue}>{summary.byCategory.length}</div>
        </div>
      </div>

      <div style={{ marginBottom: 16 }}>
        <h2 style={{ fontSize: 13, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--color-text-muted)", marginBottom: 8 }}>
          By category
        </h2>
        {summary.byCategory.length === 0 ? (
          <div className={styles.emptyState}>No approved expenses in this period.</div>
        ) : (
          <table className={styles.table} data-export-table="expenses">
              <thead>
                <tr>
                  <th>Category</th>
                <th className={styles.num}>Entries</th>
                <th className={styles.num}>Amount</th>
                <th className={styles.num}>% of total</th>
              </tr>
            </thead>
            <tbody>
              {summary.byCategory.map((c) => {
                const pct = summary.total > 0 ? (c.amount / summary.total) * 100 : 0;
                return (
                  <tr key={c.categoryName}>
                    <td><strong>{c.categoryName}</strong></td>
                    <td className={styles.num}>{c.count}</td>
                    <td className={styles.num}>{formatNaira(c.amount)}</td>
                    <td className={styles.num}>{pct.toFixed(1)}%</td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr style={{ background: "var(--color-surface-alt)", fontWeight: 700 }}>
                <td>Total</td>
                <td className={styles.num}>{summary.count}</td>
                <td className={styles.num}>{formatNaira(summary.total)}</td>
                <td className={styles.num}>100%</td>
              </tr>
            </tfoot>
          </table>
        )}
      </div>

      <div className={styles.muted} style={{ fontSize: 12 }}>
        Only approved expenses count toward P&amp;L. Pending expenses appear on{" "}
        <Link href="/expenses" className={styles.link}>the Expenses page</Link>.
      </div>
    </div>
  );
}
