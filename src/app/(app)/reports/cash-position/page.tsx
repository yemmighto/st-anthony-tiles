import Link from "next/link";
import { prisma } from "@/lib/db";
import { requirePagePermission } from "@/lib/rbac-server";
import { getCashPositionReport } from "@/lib/reports";
import { formatNaira } from "@/lib/utils";
import styles from "../reports.module.css";
import ExportTableButton from "@/components/ExportTableButton";

export default async function CashPositionPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string }>;
}) {
  const ctx = await requirePagePermission("orders.view");
  const sp = await searchParams;

  const from = sp.from ? new Date(sp.from) : undefined;
  const to = sp.to ? new Date(sp.to + "T23:59:59") : undefined;

  const report = await getCashPositionReport(prisma, ctx.session.businessId, {
    from,
    to,
  });

  const fromStr = from ? from.toISOString().slice(0, 10) : "";
  const toStr = to ? to.toISOString().slice(0, 10) : "";

  return (
    <div className={styles.reportPage}>
      <div className={styles.reportHeader}>
        <div>
          <Link href="/reports" className={styles.back}>← Reports</Link>
          <h1 className={styles.title}>Cash position (wholesale)</h1>
          <p className={styles.subtitle}>Which orders are draining your cash right now</p>
        </div>
        <ExportTableButton tableId="cash-position" filename="cash-position" />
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
          <div className={styles.kpiLabel}>Cash tied up</div>
          <div className={`${styles.kpiValue} ${styles.kpiDanger}`}>
            {formatNaira(report.totals.totalTiedUp)}
          </div>
        </div>
        <div className={styles.kpi}>
          <div className={styles.kpiLabel}>Received in advance</div>
          <div className={`${styles.kpiValue} ${styles.kpiSuccess}`}>
            {formatNaira(report.totals.totalInAdvance)}
          </div>
        </div>
        <div className={styles.kpi}>
          <div className={styles.kpiLabel}>Net exposure</div>
          <div className={`${styles.kpiValue} ${report.totals.netExposure > 0 ? styles.kpiDanger : styles.kpiSuccess}`}>
            {formatNaira(report.totals.netExposure)}
          </div>
        </div>
        <div className={styles.kpi}>
          <div className={styles.kpiLabel}>Orders tying up cash</div>
          <div className={styles.kpiValue}>{report.totals.orderCountTiedUp}</div>
        </div>
      </div>

      <h2 style={{ fontSize: 15, fontWeight: 600, marginTop: 24, marginBottom: 12 }}>
        Cash tied up ({report.tiedUp.length})
      </h2>
      {report.tiedUp.length === 0 ? (
        <div className={styles.muted} style={{ padding: 16 }}>
          No orders are currently tying up cash.
        </div>
      ) : (
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Order #</th>
                <th>Customer</th>
                <th>Date</th>
                <th className={styles.num}>Invoice</th>
                <th className={styles.num}>Cash in</th>
                <th className={styles.num}>Cash out</th>
                <th className={styles.num}>Net</th>
                <th className={styles.num}>Days old</th>
              </tr>
            </thead>
            <tbody>
              {report.tiedUp.map((r) => (
                <tr key={r.orderId}>
                  <td>
                    <Link href={`/orders/${r.orderId}`} className={styles.link}>
                      {r.orderNumber}
                    </Link>
                  </td>
                  <td>{r.customerName}</td>
                  <td className={styles.muted}>
                    {new Date(r.orderDate).toLocaleDateString("en-NG", { dateStyle: "short" })}
                  </td>
                  <td className={styles.num}>{formatNaira(r.invoiceTotal)}</td>
                  <td className={styles.num}>{formatNaira(r.cashIn)}</td>
                  <td className={styles.num}>{formatNaira(r.cashOut)}</td>
                  <td className={`${styles.num} ${styles.profitNeg}`}>{formatNaira(r.netCash)}</td>
                  <td className={styles.num}>{r.daysSinceOrder}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <h2 style={{ fontSize: 15, fontWeight: 600, marginTop: 24, marginBottom: 12 }}>
        Received in advance ({report.inAdvance.length})
      </h2>
      {report.inAdvance.length === 0 ? (
        <div className={styles.muted} style={{ padding: 16 }}>
          No customers have paid ahead.
        </div>
      ) : (
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Order #</th>
                <th>Customer</th>
                <th>Date</th>
                <th className={styles.num}>Invoice</th>
                <th className={styles.num}>Cash in</th>
                <th className={styles.num}>Cash out</th>
                <th className={styles.num}>Net</th>
                <th className={styles.num}>Days old</th>
              </tr>
            </thead>
            <tbody>
              {report.inAdvance.map((r) => (
                <tr key={r.orderId}>
                  <td>
                    <Link href={`/orders/${r.orderId}`} className={styles.link}>
                      {r.orderNumber}
                    </Link>
                  </td>
                  <td>{r.customerName}</td>
                  <td className={styles.muted}>
                    {new Date(r.orderDate).toLocaleDateString("en-NG", { dateStyle: "short" })}
                  </td>
                  <td className={styles.num}>{formatNaira(r.invoiceTotal)}</td>
                  <td className={styles.num}>{formatNaira(r.cashIn)}</td>
                  <td className={styles.num}>{formatNaira(r.cashOut)}</td>
                  <td className={`${styles.num} ${styles.profitPos}`}>{formatNaira(r.netCash)}</td>
                  <td className={styles.num}>{r.daysSinceOrder}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
