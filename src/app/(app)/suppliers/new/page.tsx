"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import styles from "../suppliers.module.css";

export default function NewSupplierPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [contactPerson, setContactPerson] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [address, setAddress] = useState("");
  const [paymentTerms, setPaymentTerms] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    const res = await fetch("/api/suppliers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name,
        contactPerson: contactPerson || undefined,
        phone: phone || undefined,
        email: email || undefined,
        address: address || undefined,
        paymentTerms: paymentTerms || undefined,
      }),
    });
    const json = await res.json();
    setSaving(false);
    if (!res.ok) { setError(json?.error?.message || "Failed"); return; }
    router.push("/suppliers");
    router.refresh();
  }

  return (
    <div className={styles.page} style={{ maxWidth: 640 }}>
      <div className={styles.header}>
        <div>
          <Link href="/suppliers" className={styles.secondaryBtn} style={{ padding: "4px 10px", fontSize: 12 }}>← Back</Link>
          <h1 className={styles.title} style={{ marginTop: 12 }}>New supplier</h1>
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
            <label className={styles.label}>Contact person</label>
            <input className={styles.input} value={contactPerson} onChange={(e) => setContactPerson(e.target.value)} />
          </div>
          <div className={styles.field}>
            <label className={styles.label}>Phone</label>
            <input className={styles.input} value={phone} onChange={(e) => setPhone(e.target.value)} />
          </div>
        </div>
        <div className={styles.field}>
          <label className={styles.label}>Email</label>
          <input className={styles.input} type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div className={styles.field}>
          <label className={styles.label}>Address</label>
          <input className={styles.input} value={address} onChange={(e) => setAddress(e.target.value)} />
        </div>
        <div className={styles.field}>
          <label className={styles.label}>Payment terms</label>
          <input className={styles.input} value={paymentTerms} onChange={(e) => setPaymentTerms(e.target.value)}
            placeholder="e.g. Net 30, 50% deposit" />
        </div>
        <div className={styles.actions}>
          <Link href="/suppliers" className={styles.secondaryBtn}>Cancel</Link>
          <button type="submit" className={styles.primaryBtn} disabled={saving}>
            {saving ? "Saving…" : "Create supplier"}
          </button>
        </div>
      </form>
    </div>
  );
}
