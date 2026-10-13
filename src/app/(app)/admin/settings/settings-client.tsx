"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import styles from "./settings.module.css";

type Initial = {
  name: string;
  currency: string;
  timezone: string;
  address: string;
  phone: string;
  email: string;
  website: string;
  logoUrl: string;
  receiptFooter: string;
  invoicePrefix: string;
  defaultTaxRate: number;
  lowStockBuffer: number;
};

export default function SettingsClient({ initial }: { initial: Initial }) {
  const router = useRouter();

  const [form, setForm] = useState<Initial>(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  function update<K extends keyof Initial>(key: K, value: Initial[K]) {
    setForm((f) => ({ ...f, [key]: value }));
    setSuccess(null);
    setError(null);
  }

  async function save() {
    setSaving(true);
    setError(null);
    setSuccess(null);

    const payload = {
      name: form.name.trim(),
      currency: form.currency.trim().toUpperCase(),
      timezone: form.timezone.trim(),
      settings: {
        address: form.address.trim(),
        phone: form.phone.trim(),
        email: form.email.trim(),
        website: form.website.trim(),
        logoUrl: form.logoUrl.trim(),
        receiptFooter: form.receiptFooter.trim(),
        invoicePrefix: form.invoicePrefix.trim(),
        defaultTaxRate: Number(form.defaultTaxRate) || 0,
        lowStockBuffer: Number(form.lowStockBuffer) || 0,
      },
    };

    try {
      const res = await fetch("/api/admin/business", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      setSaving(false);

      if (!res.ok) {
        setError(json?.error?.message || "Failed to save settings");
        return;
      }
      setSuccess("Settings saved.");
      router.refresh();
    } catch {
      setSaving(false);
      setError("Network error. Try again.");
    }
  }

  const previewInvoice = form.invoicePrefix
    ? `${form.invoicePrefix}-000001`
    : "INV-000001";

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <h1 className={styles.title}>Business settings</h1>
        <p className={styles.subtitle}>
          Company identity, receipt details and defaults. Changes take effect immediately.
        </p>
      </div>

      {error && <div className={styles.error}>{error}</div>}
      {success && <div className={styles.success}>{success}</div>}

      {/* Identity */}
      <div className={styles.card}>
        <div className={styles.cardHeader}>
          <h2 className={styles.cardTitle}>Business identity</h2>
        </div>

        <div className={styles.field}>
          <label className={styles.label}>Business name *</label>
          <input
            className={styles.input}
            value={form.name}
            onChange={(e) => update("name", e.target.value)}
            placeholder="e.g. ST ANTHONY BUILDERS EXIMPS COMPANY"
          />
        </div>

        <div className={styles.grid2}>
          <div className={styles.field}>
            <label className={styles.label}>Currency (3-letter code)</label>
            <input
              className={styles.input}
              value={form.currency}
              onChange={(e) => update("currency", e.target.value.toUpperCase())}
              maxLength={3}
              placeholder="NGN"
            />
            <div className={styles.hint}>e.g. NGN, USD, GHS</div>
          </div>
          <div className={styles.field}>
            <label className={styles.label}>Timezone</label>
            <input
              className={styles.input}
              value={form.timezone}
              onChange={(e) => update("timezone", e.target.value)}
              placeholder="Africa/Lagos"
            />
            <div className={styles.hint}>IANA timezone name</div>
          </div>
        </div>
      </div>

      {/* Contact */}
      <div className={styles.card}>
        <div className={styles.cardHeader}>
          <h2 className={styles.cardTitle}>Contact details</h2>
          <span className={styles.cardHint}>Shown on receipts & statements</span>
        </div>

        <div className={styles.field}>
          <label className={styles.label}>Address</label>
          <input
            className={styles.input}
            value={form.address}
            onChange={(e) => update("address", e.target.value)}
            placeholder="e.g. 12 Broad Street, Lagos"
          />
        </div>

        <div className={styles.grid2}>
          <div className={styles.field}>
            <label className={styles.label}>Phone</label>
            <input
              className={styles.input}
              value={form.phone}
              onChange={(e) => update("phone", e.target.value)}
              placeholder="+234 801 234 5678"
            />
          </div>
          <div className={styles.field}>
            <label className={styles.label}>Email</label>
            <input
              className={styles.input}
              type="email"
              value={form.email}
              onChange={(e) => update("email", e.target.value)}
              placeholder="hello@example.com"
            />
          </div>
        </div>

        <div className={styles.field}>
          <label className={styles.label}>Website (optional)</label>
          <input
            className={styles.input}
            value={form.website}
            onChange={(e) => update("website", e.target.value)}
            placeholder="https://example.com"
          />
        </div>

        <div className={styles.field}>
          <label className={styles.label}>Logo URL (optional)</label>
          <input
            className={styles.input}
            value={form.logoUrl}
            onChange={(e) => update("logoUrl", e.target.value)}
            placeholder="https://…/logo.png"
          />
        </div>
      </div>

      {/* Receipts */}
      <div className={styles.card}>
        <div className={styles.cardHeader}>
          <h2 className={styles.cardTitle}>Receipts & invoices</h2>
        </div>

        <div className={styles.field}>
          <label className={styles.label}>Invoice prefix</label>
          <input
            className={styles.input}
            value={form.invoicePrefix}
            onChange={(e) => update("invoicePrefix", e.target.value.toUpperCase())}
            maxLength={10}
            placeholder="INV"
          />
          <div className={styles.hint}>
            Invoice numbers look like: <strong>{previewInvoice}</strong>
          </div>
        </div>

        <div className={styles.field}>
          <label className={styles.label}>Receipt footer message</label>
          <textarea
            className={styles.textarea}
            value={form.receiptFooter}
            onChange={(e) => update("receiptFooter", e.target.value)}
            maxLength={500}
            placeholder="Thank you for your business. Returns accepted within 7 days with receipt."
          />
          <div className={styles.hint}>
            {form.receiptFooter.length}/500 characters
          </div>
        </div>
      </div>

      {/* Defaults */}
      <div className={styles.card}>
        <div className={styles.cardHeader}>
          <h2 className={styles.cardTitle}>Defaults</h2>
          <span className={styles.cardHint}>Applied to new operations</span>
        </div>

        <div className={styles.grid2}>
          <div className={styles.field}>
            <label className={styles.label}>Default tax rate (%)</label>
            <input
              className={styles.input}
              type="number"
              step="0.01"
              min="0"
              max="100"
              value={form.defaultTaxRate}
              onChange={(e) => update("defaultTaxRate", Number(e.target.value))}
            />
            <div className={styles.hint}>Set to 0 for no tax</div>
          </div>
          <div className={styles.field}>
            <label className={styles.label}>Low stock buffer</label>
            <input
              className={styles.input}
              type="number"
              step="1"
              min="0"
              value={form.lowStockBuffer}
              onChange={(e) => update("lowStockBuffer", Number(e.target.value))}
            />
            <div className={styles.hint}>Alert when on-hand ≤ (reorder + buffer)</div>
          </div>
        </div>

        <div className={styles.notice}>
          Changing currency does not convert existing amounts. Only change this on a fresh setup.
        </div>
      </div>

      <div className={styles.actions}>
        <button
          type="button"
          className={styles.secondaryBtn}
          onClick={() => setForm(initial)}
          disabled={saving}
        >
          Reset
        </button>
        <button
          type="button"
          className={styles.primaryBtn}
          onClick={save}
          disabled={saving || form.name.trim().length < 2}
        >
          {saving ? "Saving…" : "Save settings"}
        </button>
      </div>
    </div>
  );
}
