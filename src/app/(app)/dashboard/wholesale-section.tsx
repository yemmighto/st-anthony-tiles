"use client";

import { useState } from "react";
import styles from "./dashboard.module.css";
import { formatNaira } from "@/lib/utils";

type WholesaleKPIs = {
  sales: number;
  grossProfit: number;
  marginPct: number;
  orderCount: number;
};

type CustomerRow = {
  customerId: string;
  customerName: string;
  orderCount: number;
  sales: number;
  grossProfit: number;
  marginPct: number;
};

export default function WholesaleSection({
  kpis,
  customers,
  rangeLabel,
}: {
  kpis: WholesaleKPIs;
  customers: CustomerRow[];
  rangeLabel: string;
}) {
  const [sortBy, setSortBy] = useState<"sales" | "profit">("sales");

  const sorted = [...customers].sort((a, b) =>
    sortBy === "sales" ? b.sales - a.sales : b.grossProfit - a.grossProfit
  );
  const top10 = sorted.slice(0, 10);

  return (
    <div className={styles.section}>
      <div
        className={styles.card}
        style={{ padding: "20px 24px" }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 12,
            marginBottom: 16,
          }}
        >
          <div>
            <h2
              style={{
                fontSize: 14,
                fontWeight: 600,
                margin: 0,
                color: "var(--color-text)",
              }}
            >
              Top wholesale customers
            </h2>
            <div
              style={{
                fontSize: 12,
                color: "var(--color-text-muted)",
                marginTop: 4,
              }}
            >
              {kpis.orderCount} order{kpis.orderCount === 1 ? "" : "s"} ·{" "}
              {rangeLabel}
            </div>
          </div>
          <div style={{ display: "flex", gap: 6 }}>
            <button
              type="button"
              onClick={() => setSortBy("sales")}
              style={{
                padding: "5px 10px",
                fontSize: 11,
                fontWeight: 600,
                border: "1px solid var(--color-border)",
                borderRadius: 6,
                background:
                  sortBy === "sales"
                    ? "var(--color-primary)"
                    : "var(--color-bg)",
                color:
                  sortBy === "sales"
                    ? "var(--color-primary-fg)"
                    : "var(--color-text)",
                cursor: "pointer",
              }}
            >
              By Sales
            </button>
            <button
              type="button"
              onClick={() => setSortBy("profit")}
              style={{
                padding: "5px 10px",
                fontSize: 11,
                fontWeight: 600,
                border: "1px solid var(--color-border)",
                borderRadius: 6,
                background:
                  sortBy === "profit"
                    ? "var(--color-primary)"
                    : "var(--color-bg)",
                color:
                  sortBy === "profit"
                    ? "var(--color-primary-fg)"
                    : "var(--color-text)",
                cursor: "pointer",
              }}
            >
              By Profit
            </button>
          </div>
        </div>

        {top10.length === 0 ? (
          <div
            style={{
              padding: "16px 0",
              textAlign: "center",
              color: "var(--color-text-muted)",
              fontSize: 13,
            }}
          >
            No wholesale orders in this range.
          </div>
        ) : (
          <table
            style={{
              width: "100%",
              fontSize: 13,
              fontVariantNumeric: "tabular-nums",
              borderCollapse: "collapse",
            }}
          >
            <thead>
              <tr>
                {(
                  [
                    { label: "#", align: "left" as const },
                    { label: "Customer", align: "left" as const },
                    { label: "Orders", align: "right" as const },
                    { label: "Sales", align: "right" as const },
                    { label: "Profit", align: "right" as const },
                    { label: "Margin", align: "right" as const },
                  ]
                ).map((h) => (
                  <th
                    key={h.label}
                    style={{
                      textAlign: h.align,
                      padding: "8px 0",
                      borderBottom: "1px solid var(--color-border)",
                      fontSize: 11,
                      textTransform: "uppercase",
                      color: "var(--color-text-muted)",
                      fontWeight: 600,
                      letterSpacing: "0.05em",
                    }}
                  >
                    {h.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {top10.map((c, i) => (
                <tr key={c.customerId}>
                  <td
                    style={{
                      padding: "10px 0",
                      color: "var(--color-text-muted)",
                      fontWeight: 600,
                    }}
                  >
                    {i + 1}
                  </td>
                  <td style={{ padding: "10px 0" }}>
                    <strong>{c.customerName}</strong>
                  </td>
                  <td style={{ textAlign: "right", padding: "10px 0" }}>
                    {c.orderCount}
                  </td>
                  <td style={{ textAlign: "right", padding: "10px 0" }}>
                    {formatNaira(c.sales)}
                  </td>
                  <td
                    style={{
                      textAlign: "right",
                      padding: "10px 0",
                      color:
                        c.grossProfit >= 0
                          ? "var(--color-success-fg)"
                          : "var(--color-danger-fg)",
                      fontWeight: 600,
                    }}
                  >
                    {formatNaira(c.grossProfit)}
                  </td>
                  <td
                    style={{
                      textAlign: "right",
                      padding: "10px 0",
                      color: "var(--color-text-muted)",
                    }}
                  >
                    {c.marginPct.toFixed(1)}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
