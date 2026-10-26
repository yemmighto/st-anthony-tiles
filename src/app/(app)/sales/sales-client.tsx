"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import styles from "./sales.module.css";
import { formatNaira } from "@/lib/utils";

type Location = { id: string; name: string; code: string };

type SaleRow = {
  id: string;
  invoiceNumber: string;
  status: string;
  location: Location;
  cashier: { id: string; name: string };
  customer: { id: string; name: string } | null;
  subtotal: number;
  discountTotal: number;
  total: number;
  paidTotal: number;
  balanceDue: number;
  linesCount: number;
  paymentsCount: number;
  remarks: string;
  createdAt: string;
};

export default function SalesClient({
  locations,
  remarkPresets,
}: {
  locations: Location[];
  remarkPresets: string[];
}) {
  const [rows, setRows] = useState<SaleRow[]>([]);
  const [loading, setLoading] = useState(true);

  const [locationId, setLocationId] = useState("");
  const [status, setStatus] = useState("");
  const [q, setQ] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [remarkFilter, setRemarkFilter] = useState("");

  async function load() {
    setLoading(true);
    const params = new URLSearchParams();
    if (locationId) params.set("locationId", locationId);
    if (status) params.set("status", status);
    if (q) params.set("q", q);
    if (fromDate) params.set("from", fromDate);
    if (toDate) params.set("to", toDate);
    if (remarkFilter) params.set("remark", remarkFilter);
    const res = await fetch(`/api/sales?${params.toString()}`);
    const json = await res.json();
    setRows(json.data || []);
    setLoading(false);
  }

  useEffect(() => {
    const t = setTimeout(load, 200);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [locationId, status, q, fromDate, toDate, remarkFilter]);

  function fmt(iso: string) {
    return new Date(iso).toLocaleString("en-NG", {
      year: "numeric",
      month: "short",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  }

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <h1 className={styles.title}>Sales</h1>
        <p className={styles.subtitle}>
          {loading
            ? "Loading…"
            : `${rows.length} sale${rows.length === 1 ? "" : "s"}`}
        </p>
      </div>

      <div className={styles.filters}>
        <input
          className={styles.search}
          placeholder="Search by invoice number or customer…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <select
          className={styles.select}
          value={locationId}
          onChange={(e) => setLocationId(e.target.value)}
        >
          <option value="">All branches</option>
          {locations.map((l) => (
            <option key={l.id} value={l.id}>
              {l.name}
            </option>
          ))}
        </select>
        <select
          className={styles.select}
          value={status}
          onChange={(e) => setStatus(e.target.value)}
        >
          <option value="">All statuses</option>
          <option value="finalized">Finalized</option>
          <option value="reversed">Reversed</option>
        </select>
        <select
          className={styles.select}
          value={remarkFilter}
          onChange={(e) => setRemarkFilter(e.target.value)}
        >
          <option value="">All remarks</option>
          {remarkPresets.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </select>
        <input
          className={styles.search}
          type="date"
          style={{ minWidth: 140 }}
          placeholder="From"
          value={fromDate}
          onChange={(e) => setFromDate(e.target.value)}
          aria-label="From date"
        />
        <input
          className={styles.search}
          type="date"
          style={{ minWidth: 140 }}
          placeholder="To"
          value={toDate}
          onChange={(e) => setToDate(e.target.value)}
          aria-label="To date"
        />
        {(fromDate || toDate || remarkFilter) && (
          <button
            className={styles.select}
            style={{ cursor: "pointer" }}
            onClick={() => {
              setFromDate("");
              setToDate("");
              setRemarkFilter("");
            }}
          >
            Clear dates &amp; remark
          </button>
        )}
      </div>

      {rows.length === 0 && !loading ? (
        <div className={styles.emptyState}>No sales found.</div>
      ) : (
        <table className={styles.table}>
          <thead>
            <tr>
              <th>Invoice</th>
              <th>Date</th>
              <th>Branch</th>
              <th>Cashier</th>
              <th>Customer</th>
              <th>Remarks</th>
              <th className={styles.num}>Total</th>
              <th className={styles.num}>Paid</th>
              <th className={styles.num}>Balance</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((s) => (
              <tr key={s.id}>
                <td>
                  <Link
                    href={`/sales/${s.id}/receipt`}
                    className={styles.link}
                  >
                    {s.invoiceNumber}
                  </Link>
                </td>
                <td className={styles.muted}>{fmt(s.createdAt)}</td>
                <td>{s.location.name}</td>
                <td className={styles.muted}>{s.cashier.name}</td>
                <td>
                  {s.customer?.name || (
                    <span className={styles.muted}>Walk-in</span>
                  )}
                </td>
                <td style={{ fontSize: 12 }}>
                  {s.remarks || (
                    <span className={styles.muted}>—</span>
                  )}
                </td>
                <td className={styles.num}>{formatNaira(s.total)}</td>
                <td className={styles.num}>{formatNaira(s.paidTotal)}</td>
                <td className={styles.num}>{formatNaira(s.balanceDue)}</td>
                <td>
                  {s.balanceDue > 0.001 ? (
                    <span className={`${styles.badge} ${styles.badgeCredit}`}>
                      credit
                    </span>
                  ) : (
                    <span className={`${styles.badge} ${styles.badgeOk}`}>
                      paid
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
