"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import styles from "./customers.module.css";
import { formatNaira } from "@/lib/utils";

type Customer = {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  creditLimit: number | null;
  status: string;
  currentDebt: number;
};

export default function CustomersClient({ canCreate }: { canCreate: boolean }) {
  const [rows, setRows] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");

  async function load() {
    setLoading(true);
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    const res = await fetch(`/api/customers?${params.toString()}`);
    const json = await res.json();
    setRows(json.data || []);
    setLoading(false);
  }

  useEffect(() => {
    const t = setTimeout(load, 200);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div>
          <h1 className={styles.title}>Customers</h1>
          <p className={styles.subtitle}>
            {loading ? "Loading…" : `${rows.length} customer${rows.length === 1 ? "" : "s"}`}
          </p>
        </div>
        {canCreate && (
          <Link href="/customers/new" className={styles.primaryBtn}>+ New customer</Link>
        )}
      </div>

      <div className={styles.filters}>
        <input
          className={styles.search}
          placeholder="Search by name or phone…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </div>

      {rows.length === 0 && !loading ? (
        <div className={styles.emptyState}>No customers yet.</div>
      ) : (
        <table className={styles.table}>
          <thead>
            <tr>
              <th>Name</th>
              <th>Phone</th>
              <th>Email</th>
              <th className={styles.num}>Credit limit</th>
              <th className={styles.num}>Current debt</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((c) => (
              <tr key={c.id}>
                <td>
                  <Link href={`/customers/${c.id}`} className={styles.link}>{c.name}</Link>
                </td>
                <td className={styles.muted}>{c.phone || "—"}</td>
                <td className={styles.muted}>{c.email || "—"}</td>
                <td className={styles.num}>
                  {c.creditLimit != null ? formatNaira(c.creditLimit) : "—"}
                </td>
                <td className={`${styles.num} ${c.currentDebt > 0.001 ? styles.debtRed : ""}`}>
                  {formatNaira(c.currentDebt)}
                </td>
                <td>
                  {c.currentDebt > 0.001 && c.creditLimit != null && c.currentDebt >= c.creditLimit ? (
                    <span className={`${styles.badge} ${styles.badgeDanger}`}>at limit</span>
                  ) : c.currentDebt > 0.001 ? (
                    <span className={`${styles.badge} ${styles.badgeWarn}`}>owing</span>
                  ) : (
                    <span className={`${styles.badge} ${styles.badgeOk}`}>clear</span>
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
