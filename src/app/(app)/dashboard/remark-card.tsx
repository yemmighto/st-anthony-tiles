"use client";

import { useEffect, useState } from "react";
import { formatNaira } from "@/lib/utils";

type RemarkSales = {
  remark: string;
  total: number;
  saleCount: number;
  itemCount: number;
  pct: number;
};

function defaultRange() {
  const to = new Date();
  const from = new Date();
  from.setDate(from.getDate() - 29);
  return {
    from: from.toISOString().slice(0, 10),
    to: to.toISOString().slice(0, 10),
  };
}

export default function RemarkCard({
  initialData,
  initialUniqueSaleCount,
}: {
  initialData: RemarkSales[];
  initialUniqueSaleCount: number;
}) {
  const init = defaultRange();
  const [fromDate, setFromDate] = useState(init.from);
  const [toDate, setToDate] = useState(init.to);
  const [data, setData] = useState<RemarkSales[]>(initialData);
  const [uniqueSaleCount, setUniqueSaleCount] = useState(initialUniqueSaleCount);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (fromDate === init.from && toDate === init.to) return;
    (async () => {
      setLoading(true);
      try {
        const params = new URLSearchParams();
        if (fromDate) params.set("from", fromDate);
        if (toDate) params.set("to", toDate);
        const res = await fetch(
          `/api/reports/sales-by-remark?${params.toString()}`
        );
        const json = await res.json();
        setData(json.data?.rows ?? []);
        setUniqueSaleCount(json.data?.uniqueSaleCount ?? 0);
      } finally {
        setLoading(false);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fromDate, toDate]);

  const grandTotal = data.reduce((s, r) => s + r.total, 0);

  return (
    <div
      style={{
        background: "white",
        border: "1px solid var(--color-border)",
        borderRadius: "var(--radius-md)",
        padding: "var(--space-5)",
        marginBottom: "var(--space-4)",
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: "var(--space-3)",
          marginBottom: "var(--space-4)",
        }}
      >
        <h2
          style={{
            fontSize: 14,
            fontWeight: 600,
            margin: 0,
            color: "var(--color-text)",
          }}
        >
          Sales by Remark
        </h2>
        <div
          style={{
            display: "flex",
            gap: 8,
            alignItems: "center",
            flexWrap: "wrap",
          }}
        >
          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            style={{
              height: 32,
              padding: "0 8px",
              border: "1px solid var(--color-border)",
              borderRadius: 6,
              fontSize: 12,
            }}
          />
          <span style={{ fontSize: 12, color: "var(--color-text-muted)" }}>
            to
          </span>
          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            style={{
              height: 32,
              padding: "0 8px",
              border: "1px solid var(--color-border)",
              borderRadius: 6,
              fontSize: 12,
            }}
          />
        </div>
      </div>

      {loading ? (
        <div
          style={{
            padding: "var(--space-4)",
            textAlign: "center",
            color: "var(--color-text-muted)",
            fontSize: 13,
          }}
        >
          Loading…
        </div>
      ) : data.length === 0 ? (
        <div
          style={{
            padding: "var(--space-4)",
            textAlign: "center",
            color: "var(--color-text-muted)",
            fontSize: 13,
          }}
        >
          No sales in this period.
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
              <th
                style={{
                  textAlign: "left",
                  padding: "8px 0",
                  borderBottom: "1px solid var(--color-border)",
                  fontSize: 11,
                  textTransform: "uppercase",
                  color: "var(--color-text-muted)",
                  fontWeight: 600,
                  letterSpacing: "0.05em",
                }}
              >
                Remark
              </th>
              <th
                style={{
                  textAlign: "right",
                  padding: "8px 0",
                  borderBottom: "1px solid var(--color-border)",
                  fontSize: 11,
                  textTransform: "uppercase",
                  color: "var(--color-text-muted)",
                  fontWeight: 600,
                  letterSpacing: "0.05em",
                }}
              >
                Amount
              </th>
              <th
                style={{
                  textAlign: "right",
                  padding: "8px 0",
                  borderBottom: "1px solid var(--color-border)",
                  fontSize: 11,
                  textTransform: "uppercase",
                  color: "var(--color-text-muted)",
                  fontWeight: 600,
                  letterSpacing: "0.05em",
                }}
              >
                Sales
              </th>
              <th
                style={{
                  textAlign: "right",
                  padding: "8px 0",
                  borderBottom: "1px solid var(--color-border)",
                  fontSize: 11,
                  textTransform: "uppercase",
                  color: "var(--color-text-muted)",
                  fontWeight: 600,
                  letterSpacing: "0.05em",
                }}
              >
                Items
              </th>
              <th
                style={{
                  textAlign: "right",
                  padding: "8px 0",
                  borderBottom: "1px solid var(--color-border)",
                  fontSize: 11,
                  textTransform: "uppercase",
                  color: "var(--color-text-muted)",
                  fontWeight: 600,
                  letterSpacing: "0.05em",
                }}
              >
                %
              </th>
            </tr>
          </thead>
          <tbody>
            {data.map((r) => (
              <tr key={r.remark}>
                <td style={{ padding: "10px 0" }}>
                  {r.remark === "Unmarked" ? (
                    <span style={{ color: "var(--color-text-muted)" }}>
                      {r.remark}
                    </span>
                  ) : (
                    <strong>{r.remark}</strong>
                  )}
                </td>
                <td style={{ textAlign: "right", padding: "10px 0" }}>
                  {formatNaira(r.total)}
                </td>
                <td style={{ textAlign: "right", padding: "10px 0" }}>
                  {r.saleCount}
                </td>
                <td style={{ textAlign: "right", padding: "10px 0" }}>
                  {r.itemCount}
                </td>
                <td
                  style={{
                    textAlign: "right",
                    padding: "10px 0",
                    color: "var(--color-text-muted)",
                  }}
                >
                  {r.pct.toFixed(1)}%
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td
                style={{
                  padding: "12px 0",
                  borderTop: "2px solid var(--color-text)",
                  fontWeight: 700,
                }}
              >
                Total
              </td>
              <td
                style={{
                  textAlign: "right",
                  padding: "12px 0",
                  borderTop: "2px solid var(--color-text)",
                  fontWeight: 700,
                }}
              >
                {formatNaira(grandTotal)}
              </td>
              <td
                style={{
                  textAlign: "right",
                  padding: "12px 0",
                  borderTop: "2px solid var(--color-text)",
                  fontWeight: 700,
                }}
              >
                {uniqueSaleCount}
              </td>
              <td
                style={{
                  textAlign: "right",
                  padding: "12px 0",
                  borderTop: "2px solid var(--color-text)",
                  fontWeight: 700,
                }}
              ></td>
              <td
                style={{
                  textAlign: "right",
                  padding: "12px 0",
                  borderTop: "2px solid var(--color-text)",
                  fontWeight: 700,
                }}
              >
                100%
              </td>
            </tr>
          </tfoot>
        </table>
      )}

      <div
        style={{
          marginTop: "var(--space-3)",
          fontSize: 11,
          color: "var(--color-text-muted)",
          lineHeight: 1.5,
        }}
      >
        * A sale with mixed remarks appears under each remark it contains, so the
        Total sales count is lower than the sum of per-remark rows.
      </div>
    </div>
  );
}
