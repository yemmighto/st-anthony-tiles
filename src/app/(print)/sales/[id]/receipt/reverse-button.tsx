"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import styles from "./reverse-button.module.css";

export default function ReverseButton({
  saleId,
  invoiceNumber,
}: {
  saleId: string;
  invoiceNumber: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function openModal() {
    setReason("");
    setError(null);
    setOpen(true);
  }

  function closeModal() {
    if (submitting) return;
    setOpen(false);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (reason.trim().length < 3) {
      setError("Reason must be at least 3 characters");
      return;
    }

    const confirmed = window.confirm(
      "Reverse this sale?\n\nThis will:\n" +
        "• Return all sold quantities to stock\n" +
        "• Cancel any outstanding balance\n" +
        "• Issue a customer credit note for amounts already paid\n\n" +
        "This cannot be undone."
    );
    if (!confirmed) return;

    setSubmitting(true);
    try {
      const res = await fetch(`/api/sales/${saleId}/reverse`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          idempotencyKey: crypto.randomUUID(),
          reason: reason.trim(),
        }),
      });
      const json = await res.json();
      setSubmitting(false);
      if (!res.ok) {
        setError(json?.error?.message || "Failed to reverse sale");
        return;
      }
      setOpen(false);
      router.refresh();
    } catch {
      setSubmitting(false);
      setError("Network error. Try again.");
    }
  }

  return (
    <>
      <button type="button" className={styles.trigger} onClick={openModal}>
        Reverse sale
      </button>

      {open && (
        <div
          className={styles.overlay}
          onClick={(e) => e.target === e.currentTarget && closeModal()}
        >
          <div className={styles.modal}>
            <h2 className={styles.title}>Reverse sale {invoiceNumber}</h2>

            <div className={styles.warning}>
              ⚠️ This action cannot be undone. It will:
              <ul>
                <li>Return every sold quantity to stock</li>
                <li>Cancel any outstanding balance on this invoice</li>
                <li>
                  Issue a customer credit note for amounts already paid
                  (refundable or usable on future purchases)
                </li>
                <li>Mark the sale as <strong>reversed</strong></li>
              </ul>
            </div>

            {error && <div className={styles.error}>{error}</div>}

            <form onSubmit={submit}>
              <label className={styles.label}>
                Reason for reversal <span style={{ color: "#B42318" }}>*</span>
              </label>
              <textarea
                className={styles.textarea}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="e.g. Wrong items charged to customer, duplicate entry, cashier error…"
                autoFocus
                required
              />

              <div className={styles.actions}>
                <button
                  type="button"
                  className={styles.cancel}
                  onClick={closeModal}
                  disabled={submitting}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className={styles.danger}
                  disabled={submitting || reason.trim().length < 3}
                >
                  {submitting ? "Reversing…" : "Confirm reversal"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
