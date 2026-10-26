"use client";

import Link from "next/link";
import styles from "./dashboard.module.css";
import { formatNaira } from "@/lib/utils";
import RemarkCard from "./remark-card";
import type { RemarkSales } from "@/lib/reports";

type KPIs = {
  todaySales: number;
  todaySalesCount: number;
  monthSales: number;
  monthSalesCount: number;
  monthDiscounts: number;
  monthCOGS: number;
  monthGrossProfit: number;
  monthOpex: number;
  monthOperatingProfit: number;
  receivables: number;
  receivablesCount: number;
  payables: number;
  payablesCount: number;
  lowStockCount: number;
  outOfStockCount: number;
  transfersPending: number;
  inTransitUnits: number;
  shiftsWithVariance: number;
};

type DailySales = { day: string; total: number; count: number };
type BranchSales = { locationId: string; locationName: string; total: number; count: number };

export default function DashboardClient({
  user,
  kpis,
  salesByDay,
  salesByBranch,
  salesByRemark,
  uniqueSaleCount,
}: {
  user: { name: string };
  kpis: KPIs;
  salesByDay: DailySales[];
  salesByBranch: BranchSales[];
  salesByRemark: RemarkSales[];
  uniqueSaleCount: number;
}) {
  const maxDaily = Math.max(1, ...salesByDay.map((d) => d.total));

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div>
          <h1 className={styles.title}>Dashboard</h1>
          <p className={styles.subtitle}>Welcome back, {user.name}</p>
        </div>
      </div>

      {/* Row 1 — today + this month */}
      <div className={styles.section}>
        <div className={`${styles.grid} ${styles.grid4}`}>
          <Link href="/sales" className={`${styles.kpi} ${styles.kpiPrimary}`}>
            <div className={styles.kpiLabel}>Sales today</div>
            <div className={styles.kpiValue}>{formatNaira(kpis.todaySales)}</div>
            <div className={styles.kpiHint}>{kpis.todaySalesCount} transaction{kpis.todaySalesCount === 1 ? "" : "s"}</div>
          </Link>
          <Link href="/sales" className={`${styles.kpi} ${styles.kpiPrimary}`}>
            <div className={styles.kpiLabel}>Sales this month</div>
            <div className={styles.kpiValue}>{formatNaira(kpis.monthSales)}</div>
            <div className={styles.kpiHint}>{kpis.monthSalesCount} transaction{kpis.monthSalesCount === 1 ? "" : "s"}</div>
          </Link>
          <Link href="/reports/profit-loss" className={`${styles.kpi} ${styles.kpiSuccess}`}>
            <div className={styles.kpiLabel}>Gross profit (MTD)</div>
            <div className={styles.kpiValue}>{formatNaira(kpis.monthGrossProfit)}</div>
            <div className={styles.kpiHint}>Net sales − COGS</div>
          </Link>
          <Link
            href="/reports/profit-loss"
            className={`${styles.kpi} ${kpis.monthOperatingProfit >= 0 ? styles.kpiSuccess : styles.kpiDanger}`}
          >
            <div className={styles.kpiLabel}>Operating profit (MTD)</div>
            <div className={styles.kpiValue}>{formatNaira(kpis.monthOperatingProfit)}</div>
            <div className={styles.kpiHint}>After {formatNaira(kpis.monthOpex)} expenses</div>
          </Link>
        </div>
      </div>

      {/* Row 2 — chart + branches */}
      <div className={styles.section}>
        <div className={styles.twoCol}>
          <div className={styles.card}>
            <h2 className={styles.cardTitle}>Sales — last 14 days</h2>
            {salesByDay.length === 0 ? (
              <div className={styles.chartEmpty}>No sales in this period</div>
            ) : (
              <>
                <div className={styles.chart}>
                  {salesByDay.map((d) => (
                    <div
                      key={d.day}
                      className={styles.bar}
                      style={{ height: `${Math.max(2, (d.total / maxDaily) * 100)}%` }}
                    >
                      <div className={styles.barTooltip}>
                        {d.day}: {formatNaira(d.total)} ({d.count})
                      </div>
                    </div>
                  ))}
                </div>
                <div className={styles.chartLabels}>
                  {salesByDay.map((d) => (
                    <div key={d.day} className={styles.chartLabel}>
                      {d.day.slice(5)}
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>

          <div className={styles.card}>
            <h2 className={styles.cardTitle}>Sales by branch (14 days)</h2>
            {salesByBranch.length === 0 ? (
              <div className={styles.chartEmpty}>No sales yet</div>
            ) : (
              <div className={styles.branchList}>
                {salesByBranch.map((b) => (
                  <Link
                    key={b.locationId}
                    href={`/sales?locationId=${b.locationId}`}
                    className={styles.branchRow}
                  >
                    <div>
                      <div className={styles.branchName}>{b.locationName}</div>
                      <div className={styles.branchHint}>{b.count} sales</div>
                    </div>
                    <div className={styles.branchTotal}>{formatNaira(b.total)}</div>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Row 3 — sales by remark */}
      <div className={styles.section}>
        <RemarkCard
          initialData={salesByRemark}
          initialUniqueSaleCount={uniqueSaleCount}
        />
      </div>

      {/* Row 4 — money + alerts */}
      <div className={styles.section}>
        <h2 className={styles.sectionTitle}>Money</h2>
        <div className={`${styles.grid} ${styles.grid4}`}>
          <Link href="/reports/debtors" className={`${styles.kpi} ${kpis.receivables > 0 ? styles.kpiDanger : ""}`}>
            <div className={styles.kpiLabel}>Customer receivables</div>
            <div className={styles.kpiValue}>{formatNaira(kpis.receivables)}</div>
            <div className={styles.kpiHint}>{kpis.receivablesCount} open invoice{kpis.receivablesCount === 1 ? "" : "s"}</div>
          </Link>
          <Link href="/reports/payables" className={`${styles.kpi} ${kpis.payables > 0 ? styles.kpiWarning : ""}`}>
            <div className={styles.kpiLabel}>Supplier payables</div>
            <div className={styles.kpiValue}>{formatNaira(kpis.payables)}</div>
            <div className={styles.kpiHint}>{kpis.payablesCount} open receipt{kpis.payablesCount === 1 ? "" : "s"}</div>
          </Link>
          <Link href="/expenses" className={styles.kpi}>
            <div className={styles.kpiLabel}>Expenses (MTD)</div>
            <div className={styles.kpiValue}>{formatNaira(kpis.monthOpex)}</div>
            <div className={styles.kpiHint}>Approved only</div>
          </Link>
          <Link href="/reports/profit-loss" className={styles.kpi}>
            <div className={styles.kpiLabel}>Discounts (MTD)</div>
            <div className={styles.kpiValue}>{formatNaira(kpis.monthDiscounts)}</div>
            <div className={styles.kpiHint}>Applied to sales</div>
          </Link>
        </div>
      </div>

      {/* Row 5 — operations alerts */}
      <div className={styles.section}>
        <h2 className={styles.sectionTitle}>Operations</h2>
        <div className={`${styles.grid} ${styles.grid4}`}>
          <Link href="/inventory?lowOnly=true" className={`${styles.kpi} ${kpis.lowStockCount > 0 ? styles.kpiWarning : ""}`}>
            <div className={styles.kpiLabel}>Low stock items</div>
            <div className={styles.kpiValue}>{kpis.lowStockCount}</div>
            <div className={styles.kpiHint}>At or below reorder level</div>
          </Link>
          <Link href="/inventory" className={`${styles.kpi} ${kpis.outOfStockCount > 0 ? styles.kpiDanger : ""}`}>
            <div className={styles.kpiLabel}>Out of stock</div>
            <div className={styles.kpiValue}>{kpis.outOfStockCount}</div>
            <div className={styles.kpiHint}>Zero on-hand</div>
          </Link>
          <Link href="/transfers" className={`${styles.kpi} ${kpis.transfersPending > 0 ? styles.kpiPrimary : ""}`}>
            <div className={styles.kpiLabel}>Transfers pending</div>
            <div className={styles.kpiValue}>{kpis.transfersPending}</div>
            <div className={styles.kpiHint}>Awaiting dispatch or receipt</div>
          </Link>
          <Link
            href="/reports/in-transit"
            className={`${styles.kpi} ${kpis.inTransitUnits > 0 ? styles.kpiWarning : ""}`}
          >
            <div className={styles.kpiLabel}>Units in transit</div>
            <div className={styles.kpiValue}>
              {kpis.inTransitUnits.toFixed(0)}
            </div>
            <div className={styles.kpiHint}>Dispatched, not yet received</div>
          </Link>
          <Link href="/shifts?status=closed" className={`${styles.kpi} ${kpis.shiftsWithVariance > 0 ? styles.kpiWarning : ""}`}>
            <div className={styles.kpiLabel}>Shifts awaiting review</div>
            <div className={styles.kpiValue}>{kpis.shiftsWithVariance}</div>
            <div className={styles.kpiHint}>Closed but not reviewed</div>
          </Link>
        </div>
      </div>
    </div>
  );
}
