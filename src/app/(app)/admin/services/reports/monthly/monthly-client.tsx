"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import styles from "../reports.module.css";
import { formatNaira } from "@/lib/utils";

type Data = {
  tripCount: number;
  tripRevenue: number;
  tripPaid: number;
  tripBalance: number;
  driverSalaries: number;
  dispatchFees: number;
  managerFees: number;
  fuelCost: number;
  otherTripCosts: number;
  totalTripCost: number;
  tripGrossProfit: number;
  expensesByType: Record<string, number>;
  nonRecurrentTotal: number;
  netServicesProfit: number;
};

export default function MonthlyClient({
  month,
  data,
}: {
  month: string;
  data: Data;
}) {
  const router = useRouter();
  const [current, setCurrent] = useState(month);

  function changeMonth(newMonth: string) {
    setCurrent(newMonth);
    router.push(`/admin/services/reports/monthly?month=${newMonth}`);
  }

  function fmtMonth(m: string) {
    const [y, mo] = m.split("-").map(Number);
    return new Date(Date.UTC(y, mo - 1, 1)).toLocaleDateString("en-NG", {
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    });
  }

  return (
    <div className={styles.page} style={{ maxWidth: 1000 }}>
      <div className={styles.header}>
        <div>
          <Link
            href="/admin/services/reports"
            className={styles.secondaryBtn}
            style={{ padding: "4px 10px", fontSize: 12 }}
          >
            ← Reports
          </Link>
          <h1 className={styles.title} style={{ marginTop: 12 }}>
            Monthly Services Section
          </h1>
          <p className={styles.subtitle}>{fmtMonth(current)}</p>
        </div>
      </div>

      <div className={styles.filters}>
        <div className={styles.filterField}>
          <label className={styles.filterLabel}>Month</label>
          <input
            type="month"
            className={styles.filterInput}
            value={current}
            onChange={(e) => changeMonth(e.target.value)}
          />
        </div>
      </div>

      <div className={styles.kpis}>
        <div className={styles.kpi}>
          <div className={styles.kpiLabel}>Revenue</div>
          <div className={styles.kpiValue}>
            {formatNaira(data.tripRevenue)}
          </div>
        </div>
        <div className={styles.kpi}>
          <div className={styles.kpiLabel}>Trip gross profit</div>
          <div
            className={`${styles.kpiValue} ${
              data.tripGrossProfit >= 0 ? styles.profitPos : styles.profitNeg
            }`}
          >
            {formatNaira(data.tripGrossProfit)}
          </div>
        </div>
        <div className={styles.kpi}>
          <div className={styles.kpiLabel}>Non-recurrent expenses</div>
          <div className={`${styles.kpiValue} ${styles.profitNeg}`}>
            {formatNaira(data.nonRecurrentTotal)}
          </div>
        </div>
        <div className={styles.kpi}>
          <div className={styles.kpiLabel}>Net Services profit</div>
          <div
            className={`${styles.kpiValue} ${
              data.netServicesProfit >= 0
                ? styles.profitPos
                : styles.profitNeg
            }`}
          >
            {formatNaira(data.netServicesProfit)}
          </div>
        </div>
      </div>

      <div
        style={{
          background: "white",
          border: "1px solid var(--color-border)",
          borderRadius: "var(--radius-md)",
          padding: "var(--space-5)",
        }}
      >
        <h2
          style={{
            fontSize: 14,
            fontWeight: 600,
            margin: "0 0 var(--space-4) 0",
            paddingBottom: "var(--space-3)",
            borderBottom: "1px solid var(--color-border)",
          }}
        >
          SERVICES SECTION — {fmtMonth(current).toUpperCase()}
        </h2>

        <table
          style={{ width: "100%", fontSize: 13, fontVariantNumeric: "tabular-nums" }}
        >
          <tbody>
            <tr>
              <td style={{ padding: "8px 0" }}>
                Revenue (customer charges)
                <span className={styles.muted}>
                  {" "}
                  · {data.tripCount} trip{data.tripCount === 1 ? "" : "s"}
                </span>
              </td>
              <td style={{ textAlign: "right", fontWeight: 600 }}>
                {formatNaira(data.tripRevenue)}
              </td>
            </tr>
            <tr>
              <td
                colSpan={2}
                style={{
                  padding: "16px 0 8px 0",
                  fontSize: 11,
                  textTransform: "uppercase",
                  color: "var(--color-text-muted)",
                  fontWeight: 600,
                  letterSpacing: "0.05em",
                }}
              >
                Trip costs
              </td>
            </tr>
            <tr>
              <td style={{ padding: "6px 0 6px 16px" }}>Driver salaries</td>
              <td style={{ textAlign: "right" }}>
                −{formatNaira(data.driverSalaries)}
              </td>
            </tr>
            <tr>
              <td style={{ padding: "6px 0 6px 16px" }}>Dispatch fees</td>
              <td style={{ textAlign: "right" }}>
                −{formatNaira(data.dispatchFees)}
              </td>
            </tr>
            <tr>
              <td style={{ padding: "6px 0 6px 16px" }}>Manager fees</td>
              <td style={{ textAlign: "right" }}>
                −{formatNaira(data.managerFees)}
              </td>
            </tr>
            <tr>
              <td style={{ padding: "6px 0 6px 16px" }}>Fuel</td>
              <td style={{ textAlign: "right" }}>
                −{formatNaira(data.fuelCost)}
              </td>
            </tr>
            <tr>
              <td style={{ padding: "6px 0 6px 16px" }}>Other trip costs</td>
              <td style={{ textAlign: "right" }}>
                −{formatNaira(data.otherTripCosts)}
              </td>
            </tr>
            <tr>
              <td
                style={{
                  padding: "12px 0",
                  borderTop: "1px solid var(--color-border)",
                  borderBottom: "1px solid var(--color-border)",
                  fontWeight: 600,
                }}
              >
                Trip gross profit
              </td>
              <td
                style={{
                  textAlign: "right",
                  borderTop: "1px solid var(--color-border)",
                  borderBottom: "1px solid var(--color-border)",
                  fontWeight: 600,
                  color:
                    data.tripGrossProfit >= 0
                      ? "var(--color-success-fg)"
                      : "var(--color-danger-fg)",
                }}
              >
                {formatNaira(data.tripGrossProfit)}
              </td>
            </tr>
            <tr>
              <td
                colSpan={2}
                style={{
                  padding: "16px 0 8px 0",
                  fontSize: 11,
                  textTransform: "uppercase",
                  color: "var(--color-text-muted)",
                  fontWeight: 600,
                  letterSpacing: "0.05em",
                }}
              >
                Non-recurrent expenses
              </td>
            </tr>
            <tr>
              <td style={{ padding: "6px 0 6px 16px" }}>Tyres</td>
              <td style={{ textAlign: "right" }}>
                −{formatNaira(data.expensesByType.tyre)}
              </td>
            </tr>
            <tr>
              <td style={{ padding: "6px 0 6px 16px" }}>
                Services / repairs
              </td>
              <td style={{ textAlign: "right" }}>
                −
                {formatNaira(
                  data.expensesByType.service + data.expensesByType.repair
                )}
              </td>
            </tr>
            <tr>
              <td style={{ padding: "6px 0 6px 16px" }}>Other</td>
              <td style={{ textAlign: "right" }}>
                −{formatNaira(data.expensesByType.other)}
              </td>
            </tr>
            <tr style={{ borderTop: "2px solid var(--color-text)" }}>
              <td
                style={{
                  padding: "16px 0 12px 0",
                  fontSize: 15,
                  fontWeight: 700,
                }}
              >
                NET SERVICES PROFIT
              </td>
              <td
                style={{
                  textAlign: "right",
                  fontSize: 15,
                  fontWeight: 700,
                  color:
                    data.netServicesProfit >= 0
                      ? "var(--color-success-fg)"
                      : "var(--color-danger-fg)",
                }}
              >
                {formatNaira(data.netServicesProfit)}
              </td>
            </tr>
            {data.netServicesProfit < 0 && (
              <tr>
                <td
                  colSpan={2}
                  style={{
                    padding: "8px 0",
                    fontSize: 12,
                    color: "var(--color-danger-fg)",
                  }}
                >
                  ⚠️ Services section ran at a loss this month
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div
        style={{
          marginTop: "var(--space-4)",
          background: "white",
          border: "1px solid var(--color-border)",
          borderRadius: "var(--radius-md)",
          padding: "var(--space-4)",
        }}
      >
        <h3
          style={{
            fontSize: 12,
            fontWeight: 600,
            margin: "0 0 var(--space-3) 0",
            color: "var(--color-text-muted)",
            textTransform: "uppercase",
            letterSpacing: "0.05em",
          }}
        >
          Customer payments this month
        </h3>
        <table
          style={{ width: "100%", fontSize: 13, fontVariantNumeric: "tabular-nums" }}
        >
          <tbody>
            <tr>
              <td style={{ padding: "6px 0" }}>Collected</td>
              <td style={{ textAlign: "right" }}>
                {formatNaira(data.tripPaid)}
              </td>
            </tr>
            <tr>
              <td style={{ padding: "6px 0" }}>Outstanding</td>
              <td
                style={{
                  textAlign: "right",
                  color:
                    data.tripBalance > 0.01
                      ? "var(--color-danger-fg)"
                      : "var(--color-success-fg)",
                  fontWeight: 500,
                }}
              >
                {formatNaira(data.tripBalance)}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}
