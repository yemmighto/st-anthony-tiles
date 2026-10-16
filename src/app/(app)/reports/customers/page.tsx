import Link from "next/link";
import { prisma } from "@/lib/db";
import { requirePagePermission } from "@/lib/rbac-server";
import { getCustomerPerformanceReport, monthRange } from "@/lib/reports";
import { formatNaira } from "@/lib/utils";
import styles from "../reports.module.css";
import ExportTableButton from "@/components/ExportTableButton";

export default async function CustomerPerformancePage({
  searchParams,
}: {
  searchParams: Promise<{
    from?: string;
    to?: string;
    sortBy?: string;
  }>;
}) {
  const ctx = await requirePagePermission("orders.view");
  const sp = await searchParams;

  const defaultRange = monthRange();
  const from = sp.from ? new Date(sp.from) : defaultRange.from;
  const to = sp.to ? new Date(sp.to + "T23:59:59") : defaultRange.to;

  const sortBy =
    sp.sortBy === "revenue" || sp.sortBy === "outstanding"
      ? sp.sortBy
      : "profit";

  const rows = await getCustomerPerformanceReport(
    prisma,
    ctx.session.businessId,
    { from, to, sortBy }
  );

  const fromStr = from.toISOString().slice(0, 10);
  const toStr = to.toISOString().slice(0, 10);

  const totals = rows.reduce(
    (acc, r) => ({
      orders: acc.orders + r.orderCount,
      revenue: acc.revenue + r.totalRevenue,
      profit: acc.profit + r.totalGrossProfit,
      outstanding: acc.outstanding + r.outstandingReceivables,
    }),
    { orders: 0, revenue: 0, profit: 0, outstanding: 0 }
  );

  return (
    <div className={styles.reportPage}>
      <div className={styles.reportHeader}>
        <div>
          <Link href="/reports" className={styles.back}>← Reports</Link>
          <h1 className={styles.title}>Customer performance</h1>
          <p className={styles.subtitle}>
            {fromStr} to {toStr} · {rows.length} customer{rows.length === 1 ? "" : "s"}
          </p>
        </div>
        <ExportTableButton tableId="customer-perf" filename="customer-performance" />
      </div>

      <form method="get" className={styles.filters}>
        <label className={styles.muted}>From</label>
        <input className={styles.input} type="date" name="from" defaultValue={fromStr} />
        <label className={styles.muted}>To</label>
        <input className={styles.input} type="date" name="to" defaultValue={toStr} />
        <select className={styles.select} name="sortBy" defaultValue={sortBy}>
          <option value="profit">Sort by: Profit</option>
          <option value="revenue">Sort by: Revenue</option>
          <option value="outstanding">Sort by: Outstanding</option>
        </select>
        <button type="submit" className={styles.primaryBtn}>Apply</button>
      </form>

      <div className={styles.kpis}>
        <div className={styles.kpi}>
          <div className={styles.kpiLabel}>Total orders</div>
          <div className={styles.kpiValue}>{totals.orders}</div>
        </div>
        <div className={styles.kpi}>
          <div className={styles.kpiLabel}>Total revenue</div>
          <div className={styles.kpiValue}>{formatNaira(totals.revenue)}</div>
        </div>
        <div className={styles.kpi}>
          <div className={styles.kpiLabel}>Total gross profit</div>
          <div className={`${styles.kpiValue} ${totals.profit >= 0 ? styles.kpiSuccess : styles.kpiDanger}`}>
            {formatNaira(totals.profit)}
          </div>
        </div>
        <div className={styles.kpi}>
          <div className={styles.kpiLabel}>Total outstanding</div>
          <div className={`${styles.kpiValue} ${totals.outstanding > 0 ? styles.kpiDanger : ""}`}>
            {formatNaira(totals.outstanding)}
          </div>
        </div>
      </div>

      {rows.length === 0 ? (
        <div className={styles.muted} style={{ padding: 24, textAlign: "center" }}>
          No customer data in this period.
        </div>
      ) : (
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Customer</th>
                <th>Phone</th>
                <th className={styles.num}>Orders</th>
                <th className={styles.num}>Revenue</th>
                <th className={styles.num}>Supplier cost</th>
                <th className={styles.num}>Delivery cost</th>
                <th className={styles.num}>Gross profit</th>
                <th className={styles.num}>Margin</th>
                <th className={styles.num}>Outstanding</th>
                <th className={styles.num}>Oldest unpaid</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.customerId}>
                  <td>
                    <Link href={`/customers/${r.customerId}`} className={styles.link}>
                      {r.customerName}
                    </Link>
                  </td>
                  <td className={styles.muted}>{r.phone || "—"}</td>
                  <td className={styles.num}>{r.orderCount}</td>
                  <td className={styles.num}>{formatNaira(r.totalRevenue)}</td>
                  <td className={styles.num}>{formatNaira(r.totalSupplierCost)}</td>
                  <td className={styles.num}>{formatNaira(r.totalDeliveryCost)}</td>
                  <td className={`${styles.num} ${r.totalGrossProfit >= 0 ? styles.profitPos : styles.profitNeg}`}>
                    {formatNaira(r.totalGrossProfit)}
                  </td>
                  <td className={styles.num}>
                    {r.avgMarginPct != null ? `${r.avgMarginPct}%` : "—"}
                  </td>
                  <td className={`${styles.num} ${r.outstandingReceivables > 0.001 ? styles.profitNeg : ""}`}>
                    {formatNaira(r.outstandingReceivables)}
                  </td>
                  <td className={styles.num}>
                    {r.oldestUnpaidDays != null ? `${r.oldestUnpaidDays}d` : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Hidden export table */}
      <table
        data-export-table="customer-perf"
        style={{ position: "absolute", left: -99999, width: 1, height: 1, opacity: 0 }}
        aria-hidden="true"
      >
        <thead>
          <tr>
            <th>Customer</th>
            <th>Phone</th>
            <th>Orders</th>
            <th>Revenue</th>
            <th>Supplier cost</th>
            <th>Delivery cost</th>
            <th>Gross profit</th>
            <th>Margin %</th>
            <th>Outstanding</th>
            <th>Oldest unpaid (days)</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.customerId}>
              <td>{r.customerName}</td>
              <td>{r.phone || ""}</td>
              <td>{r.orderCount}</td>
              <td>{r.totalRevenue.toFixed(2)}</td>
              <td>{r.totalSupplierCost.toFixed(2)}</td>
              <td>{r.totalDeliveryCost.toFixed(2)}</td>
              <td>{r.totalGrossProfit.toFixed(2)}</td>
              <td>{r.avgMarginPct ?? ""}</td>
              <td>{r.outstandingReceivables.toFixed(2)}</td>
              <td>{r.oldestUnpaidDays ?? ""}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
