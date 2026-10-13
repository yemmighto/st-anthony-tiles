"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import styles from "../customers.module.css";

export default function NewCustomerPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [address, setAddress] = useState("");
  const [creditLimit, setCreditLimit] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    const res = await fetch("/api/customers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name,
        phone: phone || undefined,
        email: email || undefined,
        address: address || undefined,
        creditLimit: creditLimit === "" ? null : Number(creditLimit),
      }),
    });
    const json = await res.json();
    setSaving(false);
    if (!res.ok) { setError(json?.error?.message || "Failed"); return; }
    router.push("/customers");
    router.refresh();
  }

  return (
    <div className={styles.page} style={{ maxWidth: 640 }}>
      <div className={styles.header}>
        <div>
          <Link href="/customers" className={styles.secondaryBtn} style={{ padding: "4px 10px", fontSize: 12 }}>← Back</Link>
          <h1 className={styles.title} style={{ marginTop: 12 }}>New customer</h1>
        </div>
      </div>

      {error && <div className={styles.error}>{error}</div>}

      <form onSubmit={submit} className={styles.formCard}>
        <div className={styles.field}>
          <label className={styles.label}>Name *</label>
          <input className={styles.input} required value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div className={styles.grid2}>
          <div className={styles.field}>
            <label className={styles.label}>Phone</label>
            <input className={styles.input} value={phone} onChange={(e) => setPhone(e.target.value)} />
          </div>
          <div className={styles.field}>
            <label className={styles.label}>Email</label>
            <input className={styles.input} type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
        </div>
        <div className={styles.field}>
          <label className={styles.label}>Address</label>
          <input className={styles.input} value={address} onChange={(e) => setAddress(e.target.value)} />
        </div>
        <div className={styles.field}>
          <label className={styles.label}>Credit limit (₦) — leave blank for no credit</label>
          <input className={styles.input} type="number" step="0.01" min="0" value={creditLimit} onChange={(e) => setCreditLimit(e.target.value)} />
        </div>

        <div className={styles.actions}>
          <Link href="/customers" className={styles.secondaryBtn}>Cancel</Link>
          <button type="submit" className={styles.primaryBtn} disabled={saving}>
            {saving ? "Saving…" : "Create customer"}
          </button>
        </div>
      </form>
    </div>
  );
}
