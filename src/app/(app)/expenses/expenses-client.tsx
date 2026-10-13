"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import styles from "./expenses.module.css";
import { formatNaira } from "@/lib/utils";

type Option = { id: string; name: string; code?: string };

type Expense = {
  id: string;
  reference: string;
  amount: number;
  description: string;
  expenseDate: string;
  paymentMethod: string;
  status: string;
  category: { id: string; name: string };
  location: { id: string; name: string; code: string } | null;
  recordedBy: string;
  approvedBy: string | null;
};

export default function ExpensesClient({
  categories,
  locations,
  canCreate,
  canApprove,
}: {
  categories: Option[];
  locations: Option[];
  canCreate: boolean;
  canApprove: boolean;
}) {
  const router = useRouter();
  const [rows, setRows] = useState<Expense[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);

  const [categoryId, setCategoryId] = useState("");
  const [locationId, setLocationId] = useState("");
  const [status, setStatus] = useState("");

  async function load() {
    setLoading(true);
    const params = new URLSearchParams();
    if (categoryId) params.set("categoryId", categoryId);
    if (locationId) params.set("locationId", locationId);
    if (status) params.set("status", status);
    const res = await fetch(`/api/expenses?${params.toString()}`);
    const json = await res.json();
    setRows(json.data?.expenses || []);
    setTotal(json.data?.totalApproved || 0);
    setLoading(false);
  }

  useEffect(() => {
    const t = setTimeout(load, 150);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [categoryId, locationId, status]);

  function badgeClass(s: string) {
    if (s === "pending") return styles.badgePending;
    if (s === "approved") return styles.badgeApproved;
    return styles.badgeRejected;
  }

  async function decide(id: string, action: "approve" | "reject") {
    const reason =
      action === "reject"
        ? window.prompt("Reason for rejection?") || undefined
        : undefined;
    if (action === "reject" && !reason) return;

    const res = await fetch(`/api/expenses/${id}/decide`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, notes: reason }),
    });
    if (res.ok) router.refresh();
    else {
      const json = await res.json();
      alert(json?.error?.message || "Failed");
    }
  }

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div>
          <h1 className={styles.title}>Expenses</h1>
          <p className={styles.subtitle}>
            {loading ? "Loading…" : `${rows.length} expense${rows.length === 1 ? "" : "s"} · total approved ${formatNaira(total)}`}
          </p>
        </div>
        {canCreate && (
          <Link href="/expenses/new" className={styles.primaryBtn}>+ Record expense</Link>
        )}
      </div>

      <div className={styles.filters}>
        <select className={styles.select} value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
          <option value="">All categories</option>
          {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <select className={styles.select} value={locationId} onChange={(e) => setLocationId(e.target.value)}>
          <option value="">All branches</option>
          {locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
        </select>
        <select className={styles.select} value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All statuses</option>
          <option value="pending">Pending</option>
          <option value="approved">Approved</option>
          <option value="rejected">Rejected</option>
        </select>
      </div>

      {rows.length === 0 && !loading ? (
        <div className={styles.emptyState}>No expenses recorded yet.</div>
      ) : (
        <table className={styles.table}>
          <thead>
            <tr>
              <th>Reference</th>
              <th>Date</th>
              <th>Category</th>
              <th>Description</th>
              <th>Branch</th>
              <th>Recorded by</th>
              <th className={styles.num}>Amount</th>
              <th>Status</th>
              {canApprove && <th></th>}
            </tr>
          </thead>
          <tbody>
            {rows.map((e) => (
              <tr key={e.id}>
                <td><span className={styles.muted}>{e.reference}</span></td>
                <td className={styles.muted}>
                  {new Date(e.expenseDate).toLocaleDateString("en-NG", { dateStyle: "medium" })}
                </td>
                <td>{e.category.name}</td>
                <td>{e.description}</td>
                <td className={styles.muted}>{e.location?.name || "Business-wide"}</td>
                <td className={styles.muted}>{e.recordedBy}</td>
                <td className={styles.num}>{formatNaira(e.amount)}</td>
                <td>
                  <span className={`${styles.badge} ${badgeClass(e.status)}`}>{e.status}</span>
                </td>
                {canApprove && (
                  <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                    {e.status === "pending" && (
                      <>
                        <button className={styles.primaryBtn} style={{ padding: "4px 10px", fontSize: 12, marginRight: 6 }}
                          onClick={() => decide(e.id, "approve")}>Approve</button>
                        <button className={styles.dangerBtn}
                          onClick={() => decide(e.id, "reject")}>Reject</button>
                      </>
                    )}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
