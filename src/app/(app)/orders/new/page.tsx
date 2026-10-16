"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import styles from "../orders.module.css";

type Customer = { id: string; name: string; phone: string | null };

export default function NewOrderPage() {
  const router = useRouter();
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [customerId, setCustomerId] = useState("");
  const [expectedDeliveryDate, setExpectedDeliveryDate] = useState("");
  const [destinationState, setDestinationState] = useState("");
  const [destinationAddress, setDestinationAddress] = useState("");
  const [deliveryBillingMode, setDeliveryBillingMode] = useState<"separate" | "included">("separate");
  const [notes, setNotes] = useState("");

  useEffect(() => {
    fetch("/api/customers")
      .then((r) => r.json())
      .then((j) => setCustomers(j.data || []));
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!customerId) {
      setError("Select a customer");
      return;
    }

    setLoading(true);
    const res = await fetch("/api/orders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        customerId,
        expectedDeliveryDate: expectedDeliveryDate || null,
        destinationState: destinationState || null,
        destinationAddress: destinationAddress || null,
        deliveryBillingMode,
        notes: notes || null,
      }),
    });
    const json = await res.json();
    setLoading(false);
    if (!res.ok) {
      setError(json?.error?.message || "Failed to create order");
      return;
    }
    router.push(`/orders/${json.data.id}`);
    router.refresh();
  }

  return (
    <div className={styles.page} style={{ maxWidth: 720 }}>
      <div className={styles.header}>
        <div>
          <Link href="/orders" className={styles.secondaryBtn} style={{ padding: "4px 10px", fontSize: 12 }}>
            ← Back
          </Link>
          <h1 className={styles.title} style={{ marginTop: 12 }}>New wholesale order</h1>
          <p className={styles.subtitle}>Take a customer order. You'll add product lines next.</p>
        </div>
      </div>

      {error && <div className={styles.error}>{error}</div>}

      <form onSubmit={submit}>
        <div className={styles.card}>
          <div className={styles.field}>
            <label className={styles.label}>Customer</label>
            <select
              className={styles.select2}
              value={customerId}
              onChange={(e) => setCustomerId(e.target.value)}
              required
            >
              <option value="">— Select customer —</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}{c.phone ? ` · ${c.phone}` : ""}
                </option>
              ))}
            </select>
            <div className={styles.hint}>
              Not in the list? <Link href="/customers/new" className={styles.link}>Add a customer</Link> first.
            </div>
          </div>

          <div className={styles.grid2}>
            <div className={styles.field}>
              <label className={styles.label}>Expected delivery date</label>
              <input
                className={styles.input}
                type="date"
                value={expectedDeliveryDate}
                onChange={(e) => setExpectedDeliveryDate(e.target.value)}
              />
            </div>
            <div className={styles.field}>
              <label className={styles.label}>Delivery billing</label>
              <select
                className={styles.select2}
                value={deliveryBillingMode}
                onChange={(e) => setDeliveryBillingMode(e.target.value as "separate" | "included")}
              >
                <option value="separate">Separate line on invoice</option>
                <option value="included">Baked into product prices</option>
              </select>
              <div className={styles.hint}>
                {deliveryBillingMode === "separate"
                  ? "Delivery fee will appear as its own line on the customer invoice."
                  : "Delivery fee will be hidden in the product prices you enter."}
              </div>
            </div>
          </div>

          <div className={styles.grid2}>
            <div className={styles.field}>
              <label className={styles.label}>Destination state</label>
              <input
                className={styles.input}
                value={destinationState}
                onChange={(e) => setDestinationState(e.target.value)}
                placeholder="e.g. Rivers"
              />
            </div>
            <div className={styles.field}>
              <label className={styles.label}>Destination address</label>
              <input
                className={styles.input}
                value={destinationAddress}
                onChange={(e) => setDestinationAddress(e.target.value)}
                placeholder="Street, city"
              />
            </div>
          </div>

          <div className={styles.field}>
            <label className={styles.label}>Notes (optional)</label>
            <textarea
              className={styles.textarea}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Customer will confirm final quantities Monday"
            />
          </div>
        </div>

        <div className={styles.formActions}>
          <Link href="/orders" className={styles.secondaryBtn}>Cancel</Link>
          <button type="submit" className={styles.primaryBtn} disabled={loading}>
            {loading ? "Creating…" : "Create order"}
          </button>
        </div>
      </form>
    </div>
  );
}
