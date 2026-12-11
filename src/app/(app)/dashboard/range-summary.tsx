"use client";

import styles from "./dashboard.module.css";
import { formatNaira } from "@/lib/utils";

type RangeKPIs = {
  retailSales: number;
  retailCOGS: number;
  retailGrossProfit: number;
  retailCount: number;
  wholesaleSales: number;
  wholesaleGrossProfit: number;
  wholesaleCount: number;
  totalSales: number;
  totalGrossProfit: number;
  opex: number;
  operatingProfit: number;
};

function marginPct(sales: number, gp: number) {
  return sales > 0 ? (gp / sales) * 100 : 0;
}

export default function RangeSummary({
  kpis,
  label,
}: {
  kpis: RangeKPIs;
  label: string;
}) {
  const retailMargin = marginPct(kpis.retailSales, kpis.retailGrossProfit);
  const wholesaleMargin = marginPct(
    kpis.wholesaleSales,
    kpis.wholesaleGrossProfit
  );

  return (
    <div>
      <h2 className={styles.sectionTitle}>Range summary — {label}</h2>
      <div className={`${styles.grid} ${styles.grid4}`}>
        <div className={styles.kpi}>
          <div className={styles.kpiLabel}>Retail sales</div>
          <div className={styles.kpiValue}>{formatNaira(kpis.retailSales)}</div>
          <div className={styles.kpiHint}>
            {kpis.retailCount} transaction{kpis.retailCount === 1 ? "" : "s"}
          </div>
        </div>

        <div
          className={`${styles.kpi} ${
            kpis.retailGrossProfit >= 0 ? styles.kpiSuccess : styles.kpiDanger
          }`}
        >
          <div className={styles.kpiLabel}>Retail gross profit</div>
          <div className={styles.kpiValue}>
            {formatNaira(kpis.retailGrossProfit)}
          </div>
          <div className={styles.kpiHint}>Margin {retailMargin.toFixed(1)}%</div>
        </div>

        <div className={styles.kpi}>
          <div className={styles.kpiLabel}>Wholesale sales</div>
          <div className={styles.kpiValue}>{formatNaira(kpis.wholesaleSales)}</div>
          <div className={styles.kpiHint}>
            {kpis.wholesaleCount} order{kpis.wholesaleCount === 1 ? "" : "s"}
          </div>
        </div>

        <div
          className={`${styles.kpi} ${
            kpis.wholesaleGrossProfit >= 0
              ? styles.kpiSuccess
              : styles.kpiDanger
          }`}
        >
          <div className={styles.kpiLabel}>Wholesale gross profit</div>
          <div className={styles.kpiValue}>
            {formatNaira(kpis.wholesaleGrossProfit)}
          </div>
          <div className={styles.kpiHint}>
            Margin {wholesaleMargin.toFixed(1)}%
          </div>
        </div>
      </div>

      <div
        className={`${styles.grid} ${styles.grid4}`}
        style={{ marginTop: 8 }}
      >
        <div className={styles.kpi} style={{ gridColumn: "span 2" }}>
          <div className={styles.kpiLabel}>
            Total sales (Retail + Wholesale)
          </div>
          <div className={styles.kpiValue}>{formatNaira(kpis.totalSales)}</div>
          <div className={styles.kpiHint}>
            Total gross profit {formatNaira(kpis.totalGrossProfit)}
          </div>
        </div>

        <div
          className={`${styles.kpi} ${
            kpis.operatingProfit >= 0 ? styles.kpiSuccess : styles.kpiDanger
          }`}
          style={{ gridColumn: "span 2" }}
        >
          <div className={styles.kpiLabel}>Operating profit</div>
          <div className={styles.kpiValue}>
            {formatNaira(kpis.operatingProfit)}
          </div>
          <div className={styles.kpiHint}>
            After {formatNaira(kpis.opex)} expenses
          </div>
        </div>
      </div>
    </div>
  );
}
