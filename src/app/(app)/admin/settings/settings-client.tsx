"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import styles from "./settings.module.css";
import { getContrastColor, isValidHex } from "@/lib/brand-colors";
import { uploadProductImage } from "@/lib/image-utils";

type Initial = {
  name: string;
  currency: string;
  timezone: string;
  address: string;
  phone: string;
  email: string;
  website: string;
  logoUrl: string;
  abbreviation: string;
  brandColor: string;
  topbarColor: string;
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
        abbreviation: form.abbreviation.trim(),
        brandColor: form.brandColor.trim(),
        topbarColor: form.topbarColor.trim(),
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
          <label className={styles.label}>Business abbreviation (optional)</label>
          <input
            className={styles.input}
            value={form.abbreviation}
            onChange={(e) => update("abbreviation", e.target.value)}
            placeholder="e.g. STA"
            maxLength={20}
          />
          <div style={{ fontSize: 11, color: "var(--color-text-muted)", marginTop: 4 }}>
            Short text shown next to the logo in the sidebar. Leave blank to show only the logo.
          </div>
        </div>

        <div className={styles.field}>
          <label className={styles.label}>Business logo (optional)</label>
          <LogoPicker
            value={form.logoUrl}
            onChange={(url) => update("logoUrl", url)}
          />
        </div>
      </div>

      {/* Appearance */}
      <div className={styles.card}>
        <div className={styles.cardHeader}>
          <h2 className={styles.cardTitle}>Appearance</h2>
        </div>

        <div className={styles.field}>
          <label className={styles.label}>Brand color</label>
          <ColorPicker
            value={form.brandColor}
            defaultValue="#0F3D5C"
            onChange={(hex) => update("brandColor", hex)}
            hint="Used on the sidebar, primary buttons, POS accents, invoice headers, and email templates. Text auto-flips between white and dark for readability."
          />
        </div>

        <div className={styles.field}>
          <label className={styles.label}>Topbar color</label>
          <ColorPicker
            value={form.topbarColor}
            defaultValue="#FFFFFF"
            onChange={(hex) => update("topbarColor", hex)}
            hint="The bar at the top of every page. Default is white."
          />
        </div>

        <div className={styles.field}>
          <label className={styles.label}>Preview</label>
          <BrandPreview
            brandColor={form.brandColor || "#0F3D5C"}
            topbarColor={form.topbarColor || "#FFFFFF"}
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

// ─────────────────────────────────────────────────
// Logo picker (image upload)
// ─────────────────────────────────────────────────
function LogoPicker({
  value,
  onChange,
}: {
  value: string;
  onChange: (url: string) => void;
}) {
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<string>(value);

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setUploading(true);
    setPreview(URL.createObjectURL(file));
    try {
      const url = await uploadProductImage(file);
      onChange(url);
      setPreview(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
      setPreview(value);
    } finally {
      setUploading(false);
    }
  }

  function clear() {
    onChange("");
    setPreview("");
  }

  return (
    <div style={{ display: "flex", gap: 12, alignItems: "flex-start" }}>
      <div
        style={{
          width: 100,
          height: 100,
          borderRadius: 10,
          border: "1px solid var(--color-border)",
          background: "var(--color-surface-alt)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          overflow: "hidden",
          flexShrink: 0,
          padding: 8,
        }}
      >
        {preview ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={preview}
            alt="Logo"
            style={{ maxWidth: "100%", maxHeight: "100%", objectFit: "contain" }}
          />
        ) : (
          <span style={{ fontSize: 11, color: "var(--color-text-muted)", textAlign: "center" }}>
            No logo
          </span>
        )}
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <label
            style={{
              display: "inline-block",
              padding: "6px 12px",
              fontSize: 12,
              fontWeight: 500,
              border: "1px solid var(--color-border)",
              borderRadius: 6,
              cursor: uploading ? "not-allowed" : "pointer",
              background: "white",
              opacity: uploading ? 0.6 : 1,
            }}
          >
            {uploading ? "Uploading…" : preview ? "Change" : "Upload logo"}
            <input
              type="file"
              accept="image/*"
              onChange={handleFile}
              disabled={uploading}
              style={{ display: "none" }}
            />
          </label>
          {preview && !uploading && (
            <button
              type="button"
              onClick={clear}
              style={{
                padding: "6px 12px",
                fontSize: 12,
                color: "var(--color-danger-fg)",
                border: "1px solid var(--color-border)",
                borderRadius: 6,
                cursor: "pointer",
                background: "white",
              }}
            >
              Remove
            </button>
          )}
        </div>
        <div style={{ fontSize: 11, color: "var(--color-text-muted)", marginTop: 6 }}>
          PNG or JPEG. Auto-resized. Recommended: square 400×400 with transparent background.
        </div>
        {error && (
          <div style={{ fontSize: 11, color: "var(--color-danger-fg)", marginTop: 4 }}>
            {error}
          </div>
        )}
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────
// Color picker — native swatch + hex text input + reset
// ─────────────────────────────────────────────────
function ColorPicker({
  value,
  defaultValue,
  onChange,
  hint,
}: {
  value: string;
  defaultValue: string;
  onChange: (hex: string) => void;
  hint?: string;
}) {
  const [textValue, setTextValue] = useState(value);

  // Sync external changes (e.g. reset button)
  useEffect(() => {
    setTextValue(value);
  }, [value]);

  function handleTextChange(v: string) {
    setTextValue(v);
    const trimmed = v.trim();
    if (isValidHex(trimmed)) {
      onChange(trimmed);
    }
  }

  function handleSwatchChange(hex: string) {
    setTextValue(hex);
    onChange(hex);
  }

  function handleReset() {
    setTextValue("");
    onChange("");
  }

  const effective = value || defaultValue;
  const invalidText = textValue && !isValidHex(textValue);

  return (
    <>
      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
        <input
          type="color"
          value={effective}
          onChange={(e) => handleSwatchChange(e.target.value.toUpperCase())}
          style={{
            width: 48,
            height: 40,
            padding: 2,
            border: "1px solid var(--color-border)",
            borderRadius: 8,
            cursor: "pointer",
            background: "white",
            flexShrink: 0,
          }}
          aria-label="Pick color"
        />
        <input
          className={styles.input}
          value={textValue}
          onChange={(e) => handleTextChange(e.target.value)}
          placeholder={defaultValue + " (default)"}
          style={{
            flex: 1,
            minWidth: 140,
            fontFamily: "ui-monospace, Menlo, monospace",
            borderColor: invalidText ? "var(--color-danger-fg)" : undefined,
          }}
          maxLength={7}
        />
        <button
          type="button"
          onClick={handleReset}
          style={{
            padding: "8px 12px",
            fontSize: 12,
            color: "var(--color-text-muted)",
            border: "1px solid var(--color-border)",
            borderRadius: 8,
            cursor: "pointer",
            background: "white",
            flexShrink: 0,
          }}
        >
          Reset
        </button>
      </div>
      {invalidText && (
        <div style={{ fontSize: 11, color: "var(--color-danger-fg)", marginTop: 4 }}>
          Invalid hex — use format #RRGGBB or #RGB
        </div>
      )}
      {hint && !invalidText && (
        <div style={{ fontSize: 11, color: "var(--color-text-muted)", marginTop: 4 }}>
          {hint}
        </div>
      )}
    </>
  );
}

// ─────────────────────────────────────────────────────────────────
// Brand preview — small mock of the sidebar + topbar
// ─────────────────────────────────────────────────────────────────
function BrandPreview({
  brandColor,
  topbarColor,
}: {
  brandColor: string;
  topbarColor: string;
}) {
  const brandText = getContrastColor(brandColor);
  const topbarText = getContrastColor(topbarColor);

  return (
    <div
      style={{
        display: "flex",
        gap: 0,
        borderRadius: 10,
        overflow: "hidden",
        border: "1px solid var(--color-border)",
        height: 88,
      }}
    >
      <div
        style={{
          background: brandColor,
          color: brandText,
          width: 140,
          padding: 12,
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          fontSize: 11,
          fontWeight: 600,
        }}
      >
        <div style={{ opacity: 0.92 }}>Sidebar</div>
        <div style={{ fontSize: 10, opacity: 0.7 }}>Nav item</div>
      </div>
      <div style={{ flex: 1, display: "flex", flexDirection: "column" }}>
        <div
          style={{
            background: topbarColor,
            color: topbarText,
            padding: "8px 12px",
            fontSize: 11,
            fontWeight: 600,
            borderBottom: "1px solid rgba(0,0,0,0.06)",
          }}
        >
          Topbar
        </div>
        <div
          style={{
            background: "var(--color-surface-alt)",
            padding: 12,
            fontSize: 11,
            color: "var(--color-text-muted)",
            flex: 1,
          }}
        >
          Content area
        </div>
      </div>
    </div>
  );
}
