"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import styles from "./suppliers.module.css";
import { formatNaira } from "@/lib/utils";

type Supplier = {
  id: string;
  name: string;
  contactPerson: string | null;
  phone: string | null;
  email: string | null;
  currentBalance: number;
  status: string;
};

export default function SuppliersClient({ canCreate }: { canCreate: boolean }) {
  const [rows, setRows] = useState<Supplier[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");

  async function load() {
    setLoading(true);
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    const res = await fetch(`/api/suppliers?${params.toString()}`);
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
          <h1 className={styles.title}>Suppliers</h1>
          <p className={styles.subtitle}>
            {loading ? "Loading…" : `${rows.length} supplier${rows.length === 1 ? "" : "s"}`}
          </p>
        </div>
        {canCreate && (
          <Link href="/suppliers/new" className={styles.primaryBtn}>+ New supplier</Link>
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
        <div className={styles.emptyState}>No suppliers yet.</div>
      ) : (
        <table className={styles.table}>
          <thead>
            <tr>
              <th>Name</th>
              <th>Contact</th>
              <th>Phone</th>
              <th className={styles.num}>Balance owing</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((s) => (
              <tr key={s.id}>
                <td>
                  <Link href={`/suppliers/${s.id}`} className={styles.link}>{s.name}</Link>
                </td>
                <td className={styles.muted}>{s.contactPerson || "—"}</td>
                <td className={styles.muted}>{s.phone || "—"}</td>
                <td className={`${styles.num} ${s.currentBalance > 0.001 ? styles.debtRed : ""}`}>
                  {formatNaira(s.currentBalance)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
