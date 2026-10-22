"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import styles from "../reports.module.css";
import { formatNaira } from "@/lib/utils";

type TruckRow = {
  id: string;
  serialCode: string;
  plateNumber: string | null;
  status: string;
  tripCount: number;
  revenue: number;
  tripCost: number;
  grossProfit: number;
  expenses: number;
  expensesByType: Record<string, number>;
  netProfit: number;
  margin: number;
};

export default function PerTruckClient({
  month,
  trucks,
  totalNet,
}: {
  month: string | null;
  trucks: TruckRow[];
  totalNet: number;
}) {
  const router = useRouter();

  function changeMonth(m: string) {
    if (m) {
      router.push(`/admin/services/reports/per-truck?month=${m}`);
    } else {
      router.push("/admin/services/reports/per-truck");
    }
  }

  function statusBadgeClass(status: string) {
    if (status === "active") return `${styles.badge} ${styles.badgeCompleted}`;
    if (status === "maintenance")
      return `${styles.badge} ${styles.badgeProgress}`;
    return `${styles.badge} ${styles.badgePlanned}`;
  }

  // Count how many are in the red
  const negativeCount = trucks.filter(
    (t) => t.tripCount > 0 && t.netProfit < 0
  ).length;

  return (
    <div className={styles.page}>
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
            Per-Truck Performance
          </h1>
          <p className={styles.subtitle}>
            {month
              ? new Date(Date.UTC(Number(month.split("-")[0]), Number(month.split("-")[1]) - 1, 1)).toLocaleDateString(
                  "en-NG",
                  { month: "long", year: "numeric", timeZone: "UTC" }
                )
              : "All time"}{" "}
            · {trucks.length} truck{trucks.length === 1 ? "" : "s"} ·{" "}
            {negativeCount > 0 ? (
              <strong style={{ color: "var(--color-danger-fg)" }}>
                ⚠️ {negativeCount} truck{negativeCount === 1 ? "" : "s"} running at a loss
              </strong>
            ) : (
              "All profitable ✅"
            )}
          </p>
        </div>
      </div>

      <div className={styles.filters}>
        <div className={styles.filterField}>
          <label className={styles.filterLabel}>Month</label>
          <input
            type="month"
            className={styles.filterInput}
            value={month ?? ""}
            onChange={(e) => changeMonth(e.target.value)}
          />
        </div>
        {month && (
          <div className={styles.filterActions}>
            <button
              type="button"
              className={styles.secondaryBtn}
              onClick={() => changeMonth("")}
            >
              Show all time
            </button>
          </div>
        )}
      </div>

      {trucks.length === 0 ? (
        <div className={styles.emptyState}>
          No trucks registered yet.
        </div>
      ) : (
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th style={{ width: 30 }}>#</th>
                <th>Truck</th>
                <th>Status</th>
                <th className={styles.num}>Trips</th>
                <th className={styles.num}>Revenue</th>
                <th className={styles.num}>Trip cost</th>
                <th className={styles.num}>Trip gross profit</th>
                <th className={styles.num}>Tyres</th>
                <th className={styles.num}>Service/Repair</th>
                <th className={styles.num}>Other exp.</th>
                <th className={styles.num}>Total expenses</th>
                <th className={styles.num}>NET profit</th>
                <th className={styles.num}>Margin</th>
              </tr>
            </thead>
            <tbody>
              {trucks.map((t, idx) => {
                const negative = t.tripCount > 0 && t.netProfit < 0;
                return (
                  <tr
                    key={t.id}
                    style={
                      negative
                        ? { background: "rgba(220, 38, 38, 0.04)" }
                        : undefined
                    }
                  >
                    <td className={styles.muted}>{idx + 1}</td>
                    <td>
                      <Link
                        href={`/admin/services/trucks/${t.id}`}
                        className={styles.link}
                      >
                        {t.serialCode}
                      </Link>
                      {t.plateNumber && (
                        <span className={styles.muted}> · {t.plateNumber}</span>
                      )}
                    </td>
                    <td>
                      <span className={statusBadgeClass(t.status)}>
                        {t.status}
                      </span>
                    </td>
                    <td className={styles.num}>{t.tripCount}</td>
                    <td className={styles.num}>{formatNaira(t.revenue)}</td>
                    <td className={styles.num}>{formatNaira(t.tripCost)}</td>
                    <td
                      className={`${styles.num} ${
                        t.grossProfit >= 0
                          ? styles.profitPos
                          : styles.profitNeg
                      }`}
                    >
                      {formatNaira(t.grossProfit)}
                    </td>
                    <td className={styles.num}>
                      {formatNaira(t.expensesByType.tyre)}
                    </td>
                    <td className={styles.num}>
                      {formatNaira(
                        t.expensesByType.service + t.expensesByType.repair
                      )}
                    </td>
                    <td className={styles.num}>
                      {formatNaira(t.expensesByType.other)}
                    </td>
                    <td className={styles.num}>
                      {formatNaira(t.expenses)}
                    </td>
                    <td
                      className={`${styles.num} ${
                        t.netProfit >= 0
                          ? styles.profitPos
                          : styles.profitNeg
                      }`}
                    >
                      {t.tripCount === 0 ? "—" : formatNaira(t.netProfit)}
                    </td>
                    <td className={styles.num}>
                      {t.tripCount === 0
                        ? "—"
                        : `${t.margin.toFixed(1)}%`}
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={11}>TOTAL NET</td>
                <td
                  className={styles.num}
                  style={{
                    color:
                      totalNet >= 0
                        ? "var(--color-success-fg)"
                        : "var(--color-danger-fg)",
                  }}
                >
                  {formatNaira(totalNet)}
                </td>
                <td></td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}

      <div
        style={{
          marginTop: "var(--space-3)",
          fontSize: 12,
          color: "var(--color-text-muted)",
        }}
      >
        Sorted by net profit (best to worst). Trucks with a red row are
        losing money after all expenses.
      </div>
    </div>
  );
}
