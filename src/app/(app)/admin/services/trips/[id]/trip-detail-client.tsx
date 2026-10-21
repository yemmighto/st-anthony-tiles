"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import styles from "../trips.module.css";
import { formatNaira } from "@/lib/utils";

type TripData = {
  id: string;
  tripNumber: string;
  tripDate: string;
  status: string;
  truck: { id: string; serialCode: string; plateNumber: string | null };
  driver: { id: string; name: string; phone: string | null };
  customer: { id: string; name: string; phone: string | null } | null;
  customerName: string | null;
  customerPhone: string | null;
  origin: string;
  destination: string;
  distanceKm: number | null;
  loadDescription: string | null;
  loadWeightTons: number | null;
  relatedOrder: { id: string; orderNumber: string } | null;
  customerCharge: number;
  paidAmount: number;
  balanceDue: number;
  driverSalary: number;
  dispatchFee: number;
  managerFee: number;
  fuelLitres: number;
  dieselPricePerLitre: number;
  fuelCost: number;
  otherExpenses: number;
  totalTripCost: number;
  grossProfit: number;
  notes: string | null;
  createdBy: string;
  createdAt: string;
  expenses: { id: string; type: string; description: string; amount: number; expenseDate: string }[];
};

export default function TripDetailClient({
  canEdit,
  canDelete,
  trip,
}: {
  canEdit: boolean;
  canDelete: boolean;
  trip: TripData;
}) {
  const router = useRouter();

  async function handleDelete() {
    if (!confirm(`Delete trip ${trip.tripNumber}? This cannot be undone.`)) return;
    const res = await fetch(`/api/trips/${trip.id}`, { method: "DELETE" });
    const json = await res.json();
    if (!res.ok) {
      alert(json?.error?.message || "Failed to delete");
      return;
    }
    router.push("/admin/services/trips");
    router.refresh();
  }

  function statusBadgeClass(status: string) {
    if (status === "completed") return `${styles.badge} ${styles.badgeCompleted}`;
    if (status === "planned") return `${styles.badge} ${styles.badgePlanned}`;
    if (status === "in_progress") return `${styles.badge} ${styles.badgeProgress}`;
    if (status === "paid") return `${styles.badge} ${styles.badgePaid}`;
    return styles.badge;
  }

  const dateStr = new Date(trip.tripDate).toLocaleDateString("en-NG", { dateStyle: "medium" });

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div>
          <Link href="/admin/services/trips" className={styles.secondaryBtn} style={{ padding: "4px 10px", fontSize: 12 }}>
            ← Back
          </Link>
          <h1 className={styles.title} style={{ marginTop: 12 }}>
            {trip.tripNumber}{" "}
            <span className={statusBadgeClass(trip.status)} style={{ marginLeft: 8, verticalAlign: "middle" }}>
              {trip.status}
            </span>
          </h1>
          <p className={styles.subtitle}>
            {dateStr} · {trip.origin} → {trip.destination}
            {trip.distanceKm ? ` · ${trip.distanceKm} km` : ""}
          </p>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          {canEdit && (
            <Link href={`/admin/services/trips/${trip.id}/edit`} className={styles.secondaryBtn}>
              Edit
            </Link>
          )}
          {canDelete && (
            <button className={styles.dangerBtn} onClick={handleDelete}>Delete</button>
          )}
        </div>
      </div>

      <div className={styles.card}>
        <div className={styles.kpis}>
          <div className={styles.kpi}>
            <div className={styles.kpiLabel}>Customer charge</div>
            <div className={styles.kpiValue}>{formatNaira(trip.customerCharge)}</div>
          </div>
          <div className={styles.kpi}>
            <div className={styles.kpiLabel}>Total trip cost</div>
            <div className={styles.kpiValue}>{formatNaira(trip.totalTripCost)}</div>
          </div>
          <div className={styles.kpi}>
            <div className={styles.kpiLabel}>Gross profit</div>
            <div className={`${styles.kpiValue} ${trip.grossProfit >= 0 ? styles.profitPos : styles.profitNeg}`}>
              {formatNaira(trip.grossProfit)}
            </div>
          </div>
          <div className={styles.kpi}>
            <div className={styles.kpiLabel}>Balance due</div>
            <div className={`${styles.kpiValue} ${trip.balanceDue > 0.001 ? styles.profitNeg : styles.profitPos}`}>
              {formatNaira(trip.balanceDue)}
            </div>
          </div>
        </div>
      </div>

      <div className={styles.card}>
        <div className={styles.cardHeader}>
          <h2 className={styles.cardTitle}>Trip details</h2>
        </div>
        <div className={styles.grid3}>
          <div>
            <div className={styles.kpiLabel}>Truck</div>
            <div>
              <span className={styles.code}>{trip.truck.serialCode}</span>
              {trip.truck.plateNumber && <span className={styles.muted}> · {trip.truck.plateNumber}</span>}
            </div>
          </div>
          <div>
            <div className={styles.kpiLabel}>Driver</div>
            <div>{trip.driver.name}</div>
            {trip.driver.phone && <div className={styles.muted}>{trip.driver.phone}</div>}
          </div>
          <div>
            <div className={styles.kpiLabel}>Customer</div>
            <div>{trip.customerName || "—"}</div>
            {trip.customerPhone && <div className={styles.muted}>{trip.customerPhone}</div>}
          </div>
          <div>
            <div className={styles.kpiLabel}>Load</div>
            <div>{trip.loadDescription || "—"}</div>
            {trip.loadWeightTons && <div className={styles.muted}>{trip.loadWeightTons} tons</div>}
          </div>
          <div>
            <div className={styles.kpiLabel}>Distance</div>
            <div>{trip.distanceKm ? `${trip.distanceKm} km` : "—"}</div>
          </div>
          <div>
            <div className={styles.kpiLabel}>Recorded by</div>
            <div>{trip.createdBy}</div>
            <div className={styles.muted}>
              {new Date(trip.createdAt).toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" })}
            </div>
          </div>
        </div>
        {trip.relatedOrder && (
          <div style={{ marginTop: 16, paddingTop: 16, borderTop: "1px solid var(--color-border)" }}>
            <div className={styles.kpiLabel}>Related order</div>
            <Link href={`/orders/${trip.relatedOrder.id}`} className={styles.link}>{trip.relatedOrder.orderNumber}</Link>
          </div>
        )}
        {trip.notes && (
          <div style={{ marginTop: 16, paddingTop: 16, borderTop: "1px solid var(--color-border)" }}>
            <div className={styles.kpiLabel}>Notes</div>
            <div style={{ whiteSpace: "pre-wrap" }}>{trip.notes}</div>
          </div>
        )}
      </div>

      <div className={styles.card}>
        <div className={styles.cardHeader}>
          <h2 className={styles.cardTitle}>Full cost breakdown</h2>
        </div>
        <table className={styles.breakdown}>
          <tbody>
            <tr>
              <td className={styles.labelCell}>Customer charge (revenue)</td>
              <td className={styles.valueCell}>{formatNaira(trip.customerCharge)}</td>
            </tr>
            <tr>
              <td className={styles.labelCell}>Amount paid by customer</td>
              <td className={styles.valueCell}>{formatNaira(trip.paidAmount)}</td>
            </tr>
            <tr>
              <td className={styles.labelCell}>Balance due</td>
              <td className={styles.valueCell} style={{ color: trip.balanceDue > 0.001 ? "var(--color-danger-fg)" : "var(--color-success-fg)" }}>
                {formatNaira(trip.balanceDue)}
              </td>
            </tr>
            <tr className={styles.total}>
              <td colSpan={2} style={{ paddingTop: 16 }}>Costs</td>
            </tr>
            <tr>
              <td className={styles.labelCell}>Driver salary</td>
              <td className={styles.valueCell}>−{formatNaira(trip.driverSalary)}</td>
            </tr>
            <tr>
              <td className={styles.labelCell}>Dispatch fee</td>
              <td className={styles.valueCell}>−{formatNaira(trip.dispatchFee)}</td>
            </tr>
            <tr>
              <td className={styles.labelCell}>Manager fee</td>
              <td className={styles.valueCell}>−{formatNaira(trip.managerFee)}</td>
            </tr>
            <tr>
              <td className={styles.labelCell}>Fuel ({trip.fuelLitres}L × {formatNaira(trip.dieselPricePerLitre)}/L)</td>
              <td className={styles.valueCell}>−{formatNaira(trip.fuelCost)}</td>
            </tr>
            <tr>
              <td className={styles.labelCell}>Other trip expenses</td>
              <td className={styles.valueCell}>−{formatNaira(trip.otherExpenses)}</td>
            </tr>
            <tr className={styles.total}>
              <td>Total trip cost</td>
              <td className={styles.valueCell}>−{formatNaira(trip.totalTripCost)}</td>
            </tr>
            <tr className={styles.grand}>
              <td style={{ color: trip.grossProfit >= 0 ? "var(--color-success-fg)" : "var(--color-danger-fg)" }}>
                Gross profit
              </td>
              <td className={styles.valueCell} style={{ color: trip.grossProfit >= 0 ? "var(--color-success-fg)" : "var(--color-danger-fg)" }}>
                {formatNaira(trip.grossProfit)}
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div className={styles.card}>
        <div className={styles.cardHeader}>
          <h2 className={styles.cardTitle}>Truck expenses (tyres, services)</h2>
        </div>
        {trip.expenses.length === 0 ? (
          <div className={styles.muted}>
            No truck expenses recorded for this trip. Truck expenses are recorded separately
            (coming in S4 — from the truck detail page).
          </div>
        ) : (
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Date</th>
                <th>Type</th>
                <th>Description</th>
                <th className={styles.num}>Amount</th>
              </tr>
            </thead>
            <tbody>
              {trip.expenses.map((e) => (
                <tr key={e.id}>
                  <td className={styles.muted}>
                    {new Date(e.expenseDate).toLocaleDateString("en-NG", { dateStyle: "medium" })}
                  </td>
                  <td style={{ textTransform: "capitalize" }}>{e.type}</td>
                  <td>{e.description}</td>
                  <td className={styles.num}>{formatNaira(e.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
