"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import styles from "./trips.module.css";
import { formatNaira } from "@/lib/utils";

type TruckOpt = { id: string; serialCode: string; plateNumber: string | null };
type DriverOpt = { id: string; name: string; phone: string | null };
type OrderOpt = {
  id: string;
  orderNumber: string;
  customerName: string;
  invoiceTotal: number;
  status: string;
};

export type TripInitial = {
  id: string;
  tripNumber: string;
  tripDate: string;
  status: string;
  truckId: string;
  driverId: string;
  customerId: string | null;
  customerName: string | null;
  customerPhone: string | null;
  origin: string;
  destination: string;
  distanceKm: number | null;
  loadDescription: string | null;
  loadWeightTons: number | null;
  relatedOrderId: string | null;
  customerCharge: number;
  paidAmount: number;
  driverSalary: number;
  dispatchFee: number;
  managerFee: number;
  fuelLitres: number;
  dieselPricePerLitre: number;
  otherExpenses: number;
  notes: string | null;
};

export default function TripForm({
  mode,
  trucks,
  drivers,
  orders,
  defaultOrderId,
  initial,
}: {
  mode: "create" | "edit";
  trucks: TruckOpt[];
  drivers: DriverOpt[];
  orders: OrderOpt[];
  defaultOrderId?: string | null;
  initial?: TripInitial;
}) {
  const router = useRouter();

  // Stable idempotency key for this form mount. Survives re-renders,
  // resets on fresh page load. Prevents double-click / network-retry
  // duplicates. Edit mode doesn't use it.
  const [idempotencyKey] = useState(() => crypto.randomUUID());

  const [tripDate, setTripDate] = useState(
    initial?.tripDate
      ? new Date(initial.tripDate).toISOString().slice(0, 10)
      : new Date().toISOString().slice(0, 10)
  );
  const [status, setStatus] = useState(initial?.status ?? "completed");
  const [truckId, setTruckId] = useState(initial?.truckId ?? trucks[0]?.id ?? "");
  const [driverId, setDriverId] = useState(initial?.driverId ?? drivers[0]?.id ?? "");
  const [origin, setOrigin] = useState(initial?.origin ?? "");
  const [destination, setDestination] = useState(initial?.destination ?? "");
  const [distanceKm, setDistanceKm] = useState(
    initial?.distanceKm != null ? String(initial.distanceKm) : ""
  );
  const [customerCharge, setCustomerCharge] = useState(
    initial ? String(initial.customerCharge) : ""
  );
  const [paidAmount, setPaidAmount] = useState(
    initial ? String(initial.paidAmount) : "0"
  );
  const [driverSalary, setDriverSalary] = useState(
    initial ? String(initial.driverSalary) : "0"
  );
  const [dispatchFee, setDispatchFee] = useState(
    initial ? String(initial.dispatchFee) : "0"
  );
  const [managerFee, setManagerFee] = useState(
    initial ? String(initial.managerFee) : "0"
  );
  const [fuelLitres, setFuelLitres] = useState(
    initial ? String(initial.fuelLitres) : "0"
  );
  const [dieselPricePerLitre, setDieselPricePerLitre] = useState(
    initial ? String(initial.dieselPricePerLitre) : ""
  );
  const [otherExpenses, setOtherExpenses] = useState(
    initial ? String(initial.otherExpenses) : "0"
  );
  const [notes, setNotes] = useState(initial?.notes ?? "");

  // ── Order picker state ──
  const [relatedOrderId, setRelatedOrderId] = useState(
    initial?.relatedOrderId ?? defaultOrderId ?? ""
  );
  const [orderSearch, setOrderSearch] = useState("");

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedOrder = orders.find((o) => o.id === relatedOrderId) ?? null;

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    if (!q) return orders.slice(0, 20);
    return orders
      .filter(
        (o) =>
          o.orderNumber.toLowerCase().includes(q) ||
          o.customerName.toLowerCase().includes(q) ||
          String(o.invoiceTotal).includes(q)
      )
      .slice(0, 20);
  }, [orderSearch, orders]);

  // ── Live P&L preview ──
  const charge = Number(customerCharge) || 0;
  const paid = Number(paidAmount) || 0;
  const salary = Number(driverSalary) || 0;
  const dispatch = Number(dispatchFee) || 0;
  const manager = Number(managerFee) || 0;
  const litres = Number(fuelLitres) || 0;
  const pricePerLitre = Number(dieselPricePerLitre) || 0;
  const other = Number(otherExpenses) || 0;

  const fuelCost = litres * pricePerLitre;
  const totalCost = salary + dispatch + manager + fuelCost + other;
  const profit = charge - totalCost;
  const balance = charge - paid;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    // Pre-submit check: warn if the linked order already has trips.
    // User can confirm to create another one (e.g. multi-truck delivery).
    if (mode === "create" && relatedOrderId) {
      try {
        const check = await fetch(
          `/api/orders/${relatedOrderId}/existing-trips`
        );
        if (check.ok) {
          const json = await check.json();
          const existing = json.data;
          if (existing?.hasTrip) {
            const tripList = (existing.trips ?? [])
              .map((t: { tripNumber: string }) => t.tripNumber)
              .join(", ");
            const proceed = window.confirm(
              `Order ${selectedOrder?.orderNumber ?? ""} already has ${
                existing.tripCount ?? existing.trips?.length ?? 0
              } trip(s): ${tripList}.\n\nCreate another delivery trip for this order anyway?`
            );
            if (!proceed) {
              return;
            }
          }
        }
      } catch {
        // network error — proceed; server idempotency is the safety net
      }
    }

    setSaving(true);

    const body = {
      tripDate,
      status,
      truckId,
      driverId,
      origin: origin.trim(),
      destination: destination.trim(),
      distanceKm: distanceKm ? Number(distanceKm) : null,
      relatedOrderId: relatedOrderId || null,
      customerCharge: charge,
      paidAmount: paid,
      driverSalary: salary,
      dispatchFee: dispatch,
      managerFee: manager,
      fuelLitres: litres,
      dieselPricePerLitre: pricePerLitre,
      otherExpenses: other,
      notes: notes.trim() || null,
      ...(mode === "create" ? { idempotencyKey } : {}),
    };

    const url = mode === "edit" ? `/api/trips/${initial!.id}` : "/api/trips";
    const method = mode === "edit" ? "PATCH" : "POST";

    try {
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = await res.json();
      setSaving(false);

      if (!res.ok) {
        setError(
          json?.error?.message ||
            `Failed to ${mode === "edit" ? "update" : "create"} trip`
        );
        return;
      }

      router.push("/admin/services/trips");
      router.refresh();
    } catch {
      setSaving(false);
      setError("Network error. Try again.");
    }
  }

  return (
    <div className={styles.page} style={{ maxWidth: 900 }}>
      <div className={styles.header}>
        <div>
          <Link
            href="/admin/services/trips"
            className={styles.secondaryBtn}
            style={{ padding: "4px 10px", fontSize: 12 }}
          >
            ← Back
          </Link>
          <h1 className={styles.title} style={{ marginTop: 12 }}>
            {mode === "edit" ? `Edit ${initial?.tripNumber}` : "Record trip"}
          </h1>
          <p className={styles.subtitle}>
            Fill in the trip details. Profit is calculated live as you type.
          </p>
        </div>
      </div>

      {error && <div className={styles.error}>{error}</div>}

      <form onSubmit={submit}>
        {/* Trip basics */}
        <div className={styles.card}>
          <div className={styles.cardHeader}>
            <h2 className={styles.cardTitle}>Trip details</h2>
          </div>

          <div className={styles.grid3}>
            <div className={styles.field}>
              <label className={styles.label}>Trip date *</label>
              <input
                className={styles.input}
                type="date"
                required
                value={tripDate}
                onChange={(e) => setTripDate(e.target.value)}
              />
            </div>
            <div className={styles.field}>
              <label className={styles.label}>Truck *</label>
              <select
                className={styles.select2}
                required
                value={truckId}
                onChange={(e) => setTruckId(e.target.value)}
              >
                <option value="">— Select —</option>
                {trucks.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.serialCode}
                    {t.plateNumber ? ` (${t.plateNumber})` : ""}
                  </option>
                ))}
              </select>
            </div>
            <div className={styles.field}>
              <label className={styles.label}>Driver *</label>
              <select
                className={styles.select2}
                required
                value={driverId}
                onChange={(e) => setDriverId(e.target.value)}
              >
                <option value="">— Select —</option>
                {drivers.map((d) => (
                  <option key={d.id} value={d.id}>{d.name}</option>
                ))}
              </select>
            </div>
          </div>

          <div className={styles.grid3}>
            <div className={styles.field}>
              <label className={styles.label}>Origin *</label>
              <input
                className={styles.input}
                required
                value={origin}
                onChange={(e) => setOrigin(e.target.value)}
                placeholder="e.g. Lagos"
              />
            </div>
            <div className={styles.field}>
              <label className={styles.label}>Destination *</label>
              <input
                className={styles.input}
                required
                value={destination}
                onChange={(e) => setDestination(e.target.value)}
                placeholder="e.g. Port Harcourt"
              />
            </div>
            <div className={styles.field}>
              <label className={styles.label}>Distance (km)</label>
              <input
                className={styles.input}
                type="number"
                step="0.01"
                min="0"
                value={distanceKm}
                onChange={(e) => setDistanceKm(e.target.value)}
              />
            </div>
          </div>

          {/* Order picker */}
          <div className={styles.field} style={{ position: "relative" }}>
            <label className={styles.label}>Linked order (optional)</label>
            {selectedOrder ? (
              <div className={styles.selectedOrder}>
                <div className={styles.selectedOrderInfo}>
                  <div>
                    <strong>{selectedOrder.orderNumber}</strong>{" "}
                    · {selectedOrder.customerName}
                  </div>
                  <div className={styles.muted} style={{ fontSize: 12 }}>
                    {formatNaira(selectedOrder.invoiceTotal)} · {selectedOrder.status}
                  </div>
                </div>
                <button
                  type="button"
                  className={styles.selectedOrderClear}
                  onClick={() => setRelatedOrderId("")}
                >
                  Clear
                </button>
              </div>
            ) : (
              <>
                <input
                  className={styles.input}
                  placeholder="Search orders by number, customer, or amount…"
                  value={orderSearch}
                  onChange={(e) => setOrderSearch(e.target.value)}
                />
                {orderSearch.length > 0 && (
                  <div className={styles.orderDropdown}>
                    {filteredOrders.length === 0 ? (
                      <div className={styles.orderEmpty}>No matching orders</div>
                    ) : (
                      filteredOrders.map((o) => (
                        <button
                          key={o.id}
                          type="button"
                          className={styles.orderOption}
                          onClick={() => {
                            setRelatedOrderId(o.id);
                            setOrderSearch("");
                          }}
                        >
                          <div>
                            <strong>{o.orderNumber}</strong> · {o.customerName}
                          </div>
                          <div
                            className={styles.muted}
                            style={{ fontSize: 12, marginTop: 2 }}
                          >
                            {formatNaira(o.invoiceTotal)} · {o.status}
                          </div>
                        </button>
                      ))
                    )}
                  </div>
                )}
                <div className={styles.hint}>
                  Leave empty for a pure truck-rental trip with no linked order.
                </div>
              </>
            )}
          </div>

          <div className={styles.field}>
            <label className={styles.label}>Status</label>
            <select
              className={styles.select2}
              value={status}
              onChange={(e) => setStatus(e.target.value)}
            >
              <option value="planned">Planned</option>
              <option value="in_progress">In progress</option>
              <option value="completed">Completed</option>
              <option value="paid">Paid</option>
            </select>
            <div className={styles.hint}>
              If balance due is zero, status will be set to <strong>Paid</strong> automatically on save.
            </div>
          </div>
        </div>

        {/* Revenue + costs */}
        <div className={styles.card}>
          <div className={styles.cardHeader}>
            <h2 className={styles.cardTitle}>Revenue & cost breakdown</h2>
          </div>

          <div className={styles.grid2}>
            <div className={styles.field}>
              <label className={styles.label}>Customer charge (₦) *</label>
              <input
                className={styles.input}
                type="number"
                step="0.01"
                min="0"
                required
                value={customerCharge}
                onChange={(e) => setCustomerCharge(e.target.value)}
              />
            </div>
            <div className={styles.field}>
              <label className={styles.label}>Amount paid by customer (₦)</label>
              <input
                className={styles.input}
                type="number"
                step="0.01"
                min="0"
                value={paidAmount}
                onChange={(e) => setPaidAmount(e.target.value)}
              />
            </div>
          </div>

          <div className={styles.grid2}>
            <div className={styles.field}>
              <label className={styles.label}>Driver salary (₦)</label>
              <input
                className={styles.input}
                type="number"
                step="0.01"
                min="0"
                value={driverSalary}
                onChange={(e) => setDriverSalary(e.target.value)}
              />
            </div>
            <div className={styles.field}>
              <label className={styles.label}>Dispatch fee (₦)</label>
              <input
                className={styles.input}
                type="number"
                step="0.01"
                min="0"
                value={dispatchFee}
                onChange={(e) => setDispatchFee(e.target.value)}
              />
            </div>
            <div className={styles.field}>
              <label className={styles.label}>Manager fee (₦)</label>
              <input
                className={styles.input}
                type="number"
                step="0.01"
                min="0"
                value={managerFee}
                onChange={(e) => setManagerFee(e.target.value)}
              />
            </div>
            <div className={styles.field}>
              <label className={styles.label}>Other trip expenses (₦)</label>
              <input
                className={styles.input}
                type="number"
                step="0.01"
                min="0"
                value={otherExpenses}
                onChange={(e) => setOtherExpenses(e.target.value)}
              />
            </div>
            <div className={styles.field}>
              <label className={styles.label}>Fuel used (litres)</label>
              <input
                className={styles.input}
                type="number"
                step="0.01"
                min="0"
                value={fuelLitres}
                onChange={(e) => setFuelLitres(e.target.value)}
              />
            </div>
            <div className={styles.field}>
              <label className={styles.label}>Diesel price per litre (₦)</label>
              <input
                className={styles.input}
                type="number"
                step="0.01"
                min="0"
                value={dieselPricePerLitre}
                onChange={(e) => setDieselPricePerLitre(e.target.value)}
              />
            </div>
          </div>

          <div className={styles.previewBox}>
            <div className={styles.previewLabel}>Live profit preview</div>
            <div className={styles.previewRow}>
              <span>Customer charge</span>
              <strong>{formatNaira(charge)}</strong>
            </div>
            <div className={styles.previewRow}>
              <span>Driver salary</span>
              <span>−{formatNaira(salary)}</span>
            </div>
            <div className={styles.previewRow}>
              <span>Dispatch fee</span>
              <span>−{formatNaira(dispatch)}</span>
            </div>
            <div className={styles.previewRow}>
              <span>Manager fee</span>
              <span>−{formatNaira(manager)}</span>
            </div>
            <div className={styles.previewRow}>
              <span>Fuel ({litres}L × ₦{pricePerLitre.toLocaleString()})</span>
              <span>−{formatNaira(fuelCost)}</span>
            </div>
            <div className={styles.previewRow}>
              <span>Other expenses</span>
              <span>−{formatNaira(other)}</span>
            </div>
            <div
              className={`${styles.previewRow} ${styles.total}`}
              style={{
                color:
                  profit >= 0
                    ? "var(--color-success-fg)"
                    : "var(--color-danger-fg)",
              }}
            >
              <span>Gross profit</span>
              <strong>{formatNaira(profit)}</strong>
            </div>
            <div
              className={styles.previewRow}
              style={{ marginTop: 8, fontSize: 12 }}
            >
              <span style={{ color: "var(--color-text-muted)" }}>
                Balance due from customer
              </span>
              <span
                style={{
                  color:
                    balance > 0.001
                      ? "var(--color-danger-fg)"
                      : "var(--color-success-fg)",
                }}
              >
                {formatNaira(Math.max(0, balance))}
              </span>
            </div>
          </div>
        </div>

        {/* Notes */}
        <div className={styles.card}>
          <div className={styles.field}>
            <label className={styles.label}>Notes</label>
            <textarea
              className={styles.textarea}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Any additional notes about this trip"
            />
          </div>
        </div>

        <div className={styles.formActions}>
          <Link href="/admin/services/trips" className={styles.secondaryBtn}>
            Cancel
          </Link>
          <button type="submit" className={styles.primaryBtn} disabled={saving}>
            {saving ? "Saving…" : mode === "edit" ? "Save changes" : "Record trip"}
          </button>
        </div>
      </form>
    </div>
  );
}
