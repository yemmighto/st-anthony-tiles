import Link from "next/link";
import { prisma } from "@/lib/db";
import { requirePagePermission } from "@/lib/rbac-server";
import { getOrderProfitReport, monthRange } from "@/lib/reports";
import { formatNaira } from "@/lib/utils";
import styles from "../reports.module.css";
import ExportTableButton from "@/components/ExportTableButton";

const STATUSES = ["", "draft", "confirmed", "ordered", "delivered", "invoiced", "closed", "cancelled"];

export default async function OrderProfitPage({
  searchParams,
}: {
  searchParams: Promise<{
    from?: string;
    to?: string;
    status?: string;
    state?: string;
    onlyUnprofitable?: string;
  }>;
}) {
  const ctx = await requirePagePermission("orders.view");
  const sp = await searchParams;

  const defaultRange = monthRange();
  const from = sp.from ? new Date(sp.from) : defaultRange.from;
  const to = sp.to ? new Date(sp.to + "T23:59:59") : defaultRange.to;

  const rows = await getOrderProfitReport(prisma, ctx.session.businessId, {
    from,
    to,
    status: sp.status || undefined,
    state: sp.state || undefined,
    onlyUnprofitable: sp.onlyUnprofitable === "true",
  });

  const fromStr = from.toISOString().slice(0, 10);
  const toStr = to.toISOString().slice(0, 10);

  const totals = rows.reduce(
    (acc, r) => ({
      revenue: acc.revenue + r.invoiceTotal,
      supplierCost: acc.supplierCost + r.supplierCostTotal,
      deliveryCost: acc.deliveryCost + r.deliveryCostPaidByUs,
      expenses: acc.expenses + r.otherExpensesTotal,
      profit: acc.profit + r.grossProfit,
      cashIn: acc.cashIn + r.cashIn,
      cashOut: acc.cashOut + r.cashOut,
    }),
    {
      revenue: 0,
      supplierCost: 0,
      deliveryCost: 0,
      expenses: 0,
      profit: 0,
      cashIn: 0,
      cashOut: 0,
    }
  );

  return (
    <div className={styles.reportPage}>
      <div className={styles.reportHeader}>
        <div>
          <Link href="/reports" className={styles.back}>← Reports</Link>
          <h1 className={styles.title}>Wholesale order profit</h1>
          <p className={styles.subtitle}>
            {fromStr} to {toStr} · {rows.length} order{rows.length === 1 ? "" : "s"}
          </p>
        </div>
        <ExportTableButton tableId="order-profit" filename="order-profit" />
      </div>

      <form method="get" className={styles.filters}>
        <label className={styles.muted}>From</label>
        <input className={styles.input} type="date" name="from" defaultValue={fromStr} />
        <label className={styles.muted}>To</label>
        <input className={styles.input} type="date" name="to" defaultValue={toStr} />
        <select className={styles.select} name="status" defaultValue={sp.status || ""}>
          {STATUSES.map((s) => (
            <option key={s} value={s}>{s || "All statuses"}</option>
          ))}
        </select>
        <input className={styles.input} name="state" placeholder="State" defaultValue={sp.state || ""} />
        <label className={styles.muted} style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <input type="checkbox" name="onlyUnprofitable" value="true" defaultChecked={sp.onlyUnprofitable === "true"} />
          Only unprofitable
        </label>
        <button type="submit" className={styles.primaryBtn}>Apply</button>
      </form>

      <div className={styles.kpis}>
        <div className={styles.kpi}>
          <div className={styles.kpiLabel}>Invoice total</div>
          <div className={styles.kpiValue}>{formatNaira(totals.revenue)}</div>
        </div>
        <div className={styles.kpi}>
          <div className={styles.kpiLabel}>Supplier cost</div>
          <div className={styles.kpiValue}>{formatNaira(totals.supplierCost)}</div>
        </div>
        <div className={styles.kpi}>
          <div className={styles.kpiLabel}>Gross profit</div>
          <div className={`${styles.kpiValue} ${totals.profit >= 0 ? styles.kpiSuccess : styles.kpiDanger}`}>
            {formatNaira(totals.profit)}
          </div>
        </div>
        <div className={styles.kpi}>
          <div className={styles.kpiLabel}>Net cash</div>
          <div className={`${styles.kpiValue} ${totals.cashIn - totals.cashOut >= 0 ? styles.kpiSuccess : styles.kpiDanger}`}>
            {formatNaira(totals.cashIn - totals.cashOut)}
          </div>
        </div>
      </div>

      {rows.length === 0 ? (
        <div className={styles.muted} style={{ padding: 24, textAlign: "center" }}>
          No orders in this period.
        </div>
      ) : (
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Order #</th>
                <th>Date</th>
                <th>Customer</th>
                <th>State</th>
                <th>Status</th>
                <th className={styles.num}>Invoice</th>
                <th className={styles.num}>Supplier</th>
                <th className={styles.num}>Delivery</th>
                <th className={styles.num}>Other</th>
                <th className={styles.num}>Profit</th>
                <th className={styles.num}>Margin</th>
                <th className={styles.num}>Net cash</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.orderId}>
                  <td>
                    <Link href={`/orders/${r.orderId}`} className={styles.link}>
                      {r.orderNumber}
                    </Link>
                  </td>
                  <td className={styles.muted}>
                    {new Date(r.orderDate).toLocaleDateString("en-NG", { dateStyle: "short" })}
                  </td>
                  <td>{r.customerName}</td>
                  <td className={styles.muted}>{r.destinationState || "—"}</td>
                  <td>
                    <span className={styles.badge}>{r.status}</span>
                  </td>
                  <td className={styles.num}>{formatNaira(r.invoiceTotal)}</td>
                  <td className={styles.num}>{formatNaira(r.supplierCostTotal)}</td>
                  <td className={styles.num}>{formatNaira(r.deliveryCostPaidByUs)}</td>
                  <td className={styles.num}>{formatNaira(r.otherExpensesTotal)}</td>
                  <td className={`${styles.num} ${r.grossProfit >= 0 ? styles.profitPos : styles.profitNeg}`}>
                    {formatNaira(r.grossProfit)}
                  </td>
                  <td className={styles.num}>
                    {r.grossMarginPct != null ? `${r.grossMarginPct}%` : "—"}
                  </td>
                  <td className={`${styles.num} ${r.netCash < 0 ? styles.profitNeg : styles.profitPos}`}>
                    {formatNaira(r.netCash)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Hidden export table */}
      <table
        data-export-table="order-profit"
        style={{ position: "absolute", left: -99999, width: 1, height: 1, opacity: 0 }}
        aria-hidden="true"
      >
        <thead>
          <tr>
            <th>Order #</th>
            <th>Date</th>
            <th>Customer</th>
            <th>State</th>
            <th>Status</th>
            <th>Invoice</th>
            <th>Supplier cost</th>
            <th>Delivery</th>
            <th>Other</th>
            <th>Gross profit</th>
            <th>Margin %</th>
            <th>Cash in</th>
            <th>Cash out</th>
            <th>Net cash</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.orderId}>
              <td>{r.orderNumber}</td>
              <td>{new Date(r.orderDate).toISOString().slice(0, 10)}</td>
              <td>{r.customerName}</td>
              <td>{r.destinationState || ""}</td>
              <td>{r.status}</td>
              <td>{r.invoiceTotal.toFixed(2)}</td>
              <td>{r.supplierCostTotal.toFixed(2)}</td>
              <td>{r.deliveryCostPaidByUs.toFixed(2)}</td>
              <td>{r.otherExpensesTotal.toFixed(2)}</td>
              <td>{r.grossProfit.toFixed(2)}</td>
              <td>{r.grossMarginPct ?? ""}</td>
              <td>{r.cashIn.toFixed(2)}</td>
              <td>{r.cashOut.toFixed(2)}</td>
              <td>{r.netCash.toFixed(2)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
