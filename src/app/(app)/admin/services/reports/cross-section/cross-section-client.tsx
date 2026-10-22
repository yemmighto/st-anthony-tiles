"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import styles from "../reports.module.css";
import { formatNaira } from "@/lib/utils";

type Data = {
  retail: {
    saleCount: number;
    revenue: number;
    cogs: number;
    grossProfit: number;
  };
  distributor: {
    orderCount: number;
    revenue: number;
    supplierCost: number;
    delivery: number;
    other: number;
    grossProfit: number;
  };
  services: {
    tripCount: number;
    revenue: number;
    tripCost: number;
    nonRecurrent: number;
    netProfit: number;
  };
  overheads: {
    count: number;
    total: number;
  };
  sectionsTotal: number;
  netBusinessProfit: number;
};

export default function CrossSectionClient({
  month,
  data,
}: {
  month: string;
  data: Data;
}) {
  const router = useRouter();
  const [current, setCurrent] = useState(month);

  function changeMonth(m: string) {
    setCurrent(m);
    router.push(`/admin/services/reports/cross-section?month=${m}`);
  }

  function fmtMonth(m: string) {
    const [y, mo] = m.split("-").map(Number);
    return new Date(Date.UTC(y, mo - 1, 1)).toLocaleDateString("en-NG", {
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    });
  }

  function margin(revenue: number, profit: number) {
    if (revenue <= 0) return "—";
    return `${((profit / revenue) * 100).toFixed(1)}%`;
  }

  function profitColor(v: number) {
    return v >= 0 ? "var(--color-success-fg)" : "var(--color-danger-fg)";
  }

  function SectionRow({
    label,
    value,
    bold,
    indent,
    muted,
    revenue,
    profit,
  }: {
    label: string;
    value: number;
    bold?: boolean;
    indent?: number;
    muted?: boolean;
    revenue?: number;
    profit?: boolean;
  }) {
    return (
      <tr>
        <td
          style={{
            padding: "6px 0",
            paddingLeft: indent ? indent : 0,
            fontWeight: bold ? 600 : 400,
            color: muted ? "var(--color-text-muted)" : undefined,
          }}
        >
          {label}
          {revenue !== undefined && !profit && (
            <span className={styles.muted}>
              {" "}· {margin(revenue, value)}
            </span>
          )}
        </td>
        <td
          style={{
            textAlign: "right",
            fontVariantNumeric: "tabular-nums",
            fontWeight: bold ? 600 : 400,
            color: profit ? profitColor(value) : undefined,
          }}
        >
          {value < 0 ? "−" : ""}
          {formatNaira(Math.abs(value))}
        </td>
      </tr>
    );
  }

  return (
    <div className={styles.page} style={{ maxWidth: 900 }}>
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
            Cross-Section Business P&amp;L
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

      {/* Hero: net business profit */}
      <div
        style={{
          background:
            data.netBusinessProfit >= 0
              ? "linear-gradient(135deg, #ECFDF5 0%, #D1FAE5 100%)"
              : "linear-gradient(135deg, #FEF2F2 0%, #FEE2E2 100%)",
          border: `1px solid ${
            data.netBusinessProfit >= 0
              ? "var(--color-success-fg)"
              : "var(--color-danger-fg)"
          }`,
          borderRadius: "var(--radius-md)",
          padding: "var(--space-5)",
          marginBottom: "var(--space-4)",
        }}
      >
        <div
          style={{
            fontSize: 12,
            textTransform: "uppercase",
            letterSpacing: "0.08em",
            color: "var(--color-text-muted)",
            fontWeight: 600,
            marginBottom: 8,
          }}
        >
          Net Business Profit · {fmtMonth(current)}
        </div>
        <div
          style={{
            fontSize: 36,
            fontWeight: 700,
            color: profitColor(data.netBusinessProfit),
            fontVariantNumeric: "tabular-nums",
          }}
        >
          {data.netBusinessProfit < 0 ? "−" : ""}
          {formatNaira(Math.abs(data.netBusinessProfit))}
        </div>
      </div>

      {/* Three-section breakdown */}
      <div
        style={{
          background: "white",
          border: "1px solid var(--color-border)",
          borderRadius: "var(--radius-md)",
          padding: "var(--space-5)",
        }}
      >
        <table
          style={{
            width: "100%",
            fontSize: 14,
            fontVariantNumeric: "tabular-nums",
          }}
        >
          <tbody>
            {/* RETAIL */}
            <tr>
              <td
                colSpan={2}
                style={{
                  paddingTop: 8,
                  paddingBottom: 8,
                  fontSize: 12,
                  fontWeight: 700,
                  textTransform: "uppercase",
                  letterSpacing: "0.06em",
                  color: "var(--color-primary)",
                  borderBottom: "2px solid var(--color-primary)",
                }}
              >
                Retail (POS)
              </td>
            </tr>
            <SectionRow
              label={`Sales (${data.retail.saleCount} sale${data.retail.saleCount === 1 ? "" : "s"})`}
              value={data.retail.revenue}
              indent={16}
            />
            <SectionRow
              label="COGS"
              value={-data.retail.cogs}
              indent={16}
              muted
            />
            <SectionRow
              label="Gross profit"
              value={data.retail.grossProfit}
              bold
              indent={16}
              profit
              revenue={data.retail.revenue}
            />

            {/* DISTRIBUTOR */}
            <tr>
              <td
                colSpan={2}
                style={{
                  paddingTop: 24,
                  paddingBottom: 8,
                  fontSize: 12,
                  fontWeight: 700,
                  textTransform: "uppercase",
                  letterSpacing: "0.06em",
                  color: "var(--color-primary)",
                  borderBottom: "2px solid var(--color-primary)",
                }}
              >
                Distributor (Wholesale)
              </td>
            </tr>
            <SectionRow
              label={`Invoice totals (${data.distributor.orderCount} order${data.distributor.orderCount === 1 ? "" : "s"})`}
              value={data.distributor.revenue}
              indent={16}
            />
            <SectionRow
              label="Supplier cost"
              value={-data.distributor.supplierCost}
              indent={16}
              muted
            />
            <SectionRow
              label="Delivery paid by us"
              value={-data.distributor.delivery}
              indent={16}
              muted
            />
            <SectionRow
              label="Other order expenses"
              value={-data.distributor.other}
              indent={16}
              muted
            />
            <SectionRow
              label="Distributor profit"
              value={data.distributor.grossProfit}
              bold
              indent={16}
              profit
              revenue={data.distributor.revenue}
            />

            {/* SERVICES */}
            <tr>
              <td
                colSpan={2}
                style={{
                  paddingTop: 24,
                  paddingBottom: 8,
                  fontSize: 12,
                  fontWeight: 700,
                  textTransform: "uppercase",
                  letterSpacing: "0.06em",
                  color: "var(--color-primary)",
                  borderBottom: "2px solid var(--color-primary)",
                }}
              >
                Services (Truck Rental)
              </td>
            </tr>
            <SectionRow
              label={`Customer charges (${data.services.tripCount} trip${data.services.tripCount === 1 ? "" : "s"})`}
              value={data.services.revenue}
              indent={16}
            />
            <SectionRow
              label="All trip costs"
              value={-data.services.tripCost}
              indent={16}
              muted
            />
            <SectionRow
              label="Non-recurrent expenses (tyres, services)"
              value={-data.services.nonRecurrent}
              indent={16}
              muted
            />
            <SectionRow
              label="Services profit"
              value={data.services.netProfit}
              bold
              indent={16}
              profit
              revenue={data.services.revenue}
            />

            {/* SECTIONS SUBTOTAL */}
            <tr>
              <td
                style={{
                  paddingTop: 24,
                  paddingBottom: 12,
                  borderTop: "2px solid var(--color-text)",
                  fontWeight: 700,
                  fontSize: 14,
                }}
              >
                Sections subtotal
              </td>
              <td
                style={{
                  textAlign: "right",
                  paddingTop: 24,
                  paddingBottom: 12,
                  borderTop: "2px solid var(--color-text)",
                  fontWeight: 700,
                  fontSize: 14,
                  color: profitColor(data.sectionsTotal),
                }}
              >
                {data.sectionsTotal < 0 ? "−" : ""}
                {formatNaira(Math.abs(data.sectionsTotal))}
              </td>
            </tr>

            {/* OVERHEADS */}
            <tr>
              <td style={{ paddingTop: 16, paddingBottom: 6 }}>
                <span style={{ color: "var(--color-text-muted)" }}>
                  Less: Business overheads (unallocated, {data.overheads.count} entr{data.overheads.count === 1 ? "y" : "ies"})
                </span>
              </td>
              <td
                style={{
                  textAlign: "right",
                  paddingTop: 16,
                  paddingBottom: 6,
                  color: "var(--color-danger-fg)",
                }}
              >
                −{formatNaira(data.overheads.total)}
              </td>
            </tr>

            {/* NET */}
            <tr>
              <td
                style={{
                  paddingTop: 16,
                  paddingBottom: 4,
                  borderTop: "2px solid var(--color-text)",
                  fontWeight: 700,
                  fontSize: 16,
                }}
              >
                NET BUSINESS PROFIT
              </td>
              <td
                style={{
                  textAlign: "right",
                  paddingTop: 16,
                  paddingBottom: 4,
                  borderTop: "2px solid var(--color-text)",
                  fontWeight: 700,
                  fontSize: 16,
                  color: profitColor(data.netBusinessProfit),
                }}
              >
                {data.netBusinessProfit < 0 ? "−" : ""}
                {formatNaira(Math.abs(data.netBusinessProfit))}
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* Warnings */}
      {data.netBusinessProfit < 0 && (
        <div
          style={{
            marginTop: "var(--space-4)",
            padding: "var(--space-4)",
            background: "var(--color-danger-bg)",
            color: "var(--color-danger-fg)",
            borderRadius: "var(--radius-md)",
            fontSize: 13,
            fontWeight: 500,
          }}
        >
          ⚠️ Business ran at a loss this month. Total losses exceed total profits
          across all sections by{" "}
          <strong>{formatNaira(Math.abs(data.netBusinessProfit))}</strong>.
        </div>
      )}

      {/* Notes */}
      <div
        style={{
          marginTop: "var(--space-4)",
          fontSize: 12,
          color: "var(--color-text-muted)",
          lineHeight: 1.6,
        }}
      >
        <strong>Notes:</strong> Retail counts finalized POS sales not linked to a
        wholesale order. Distributor counts invoiced or closed orders. Services
        nets trip costs and truck expenses. Business overheads include all
        approved/pending expenses not marked rejected. COGS for Retail uses
        line-level cost snapshots with fallback to current variant cost.
      </div>
    </div>
  );
}
