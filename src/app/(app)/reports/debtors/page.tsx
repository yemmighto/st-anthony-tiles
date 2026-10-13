import Link from "next/link";
import { prisma } from "@/lib/db";
import { requirePagePermission } from "@/lib/rbac-server";
import { getDebtors } from "@/lib/reports";
import { formatNaira } from "@/lib/utils";
import styles from "../reports.module.css";
import ExportTableButton from "@/components/ExportTableButton";

export default async function DebtorsReportPage() {
  const ctx = await requirePagePermission("reports.view");
  const debtors = await getDebtors(prisma, ctx.session.businessId, ctx.locationIds);

  const total = debtors.reduce((s, d) => s + d.debt, 0);

  const aging = { current: 0, d30: 0, d60: 0, d90: 0, over90: 0 };
  for (const d of debtors) {
    const days = d.oldestDueDays ?? 0;
    if (days <= 30) aging.current += d.debt;
    else if (days <= 60) aging.d30 += d.debt;
    else if (days <= 90) aging.d60 += d.debt;
    else if (days <= 180) aging.d90 += d.debt;
    else aging.over90 += d.debt;
  }

  return (
    <div className={styles.reportPage}>
      <div className={styles.reportHeader}>
        <div>
          <Link href="/reports" className={styles.back}>← Reports</Link>
          <h1 className={styles.title}>Customer debtors</h1>
          <p className={styles.subtitle}>
            {debtors.length} customer{debtors.length === 1 ? "" : "s"} with open balances
          </p>
        </div>
        <ExportTableButton tableId="debtors" filename="customer-debtors" />
      </div>

      <div className={styles.kpis}>
        <div className={styles.kpi}>
          <div className={styles.kpiLabel}>Total outstanding</div>
          <div className={`${styles.kpiValue} ${total > 0 ? styles.kpiDanger : ""}`}>
            {formatNaira(total)}
          </div>
        </div>
        <div className={styles.kpi}>
          <div className={styles.kpiLabel}>Customers owing</div>
          <div className={styles.kpiValue}>{debtors.length}</div>
        </div>
      </div>

      <div style={{ marginBottom: 16 }}>
        <h2 style={{ fontSize: 13, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--color-text-muted)", marginBottom: 8 }}>
          Aging summary (days since oldest open invoice)
        </h2>
        <table className={styles.table}>
          <thead>
            <tr>
              <th>0–30 days</th>
              <th>31–60 days</th>
              <th>61–90 days</th>
              <th>91–180 days</th>
              <th>180+ days</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td className={styles.num}>{formatNaira(aging.current)}</td>
              <td className={styles.num}>{formatNaira(aging.d30)}</td>
              <td className={styles.num}>{formatNaira(aging.d60)}</td>
              <td className={styles.num}>{formatNaira(aging.d90)}</td>
              <td className={styles.num}>{formatNaira(aging.over90)}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div>
        <h2 style={{ fontSize: 13, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--color-text-muted)", marginBottom: 8 }}>
          Customer detail
        </h2>
        {debtors.length === 0 ? (
          <div className={styles.emptyState}>No customer debts. 🎉</div>
        ) : (
          <table className={styles.table} data-export-table="debtors">
            <thead>
              <tr>
                <th>Customer</th>
                <th>Phone</th>
                <th className={styles.num}>Invoices</th>
                <th className={styles.num}>Credit limit</th>
                <th className={styles.num}>Outstanding</th>
                <th className={styles.num}>Oldest (days)</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {debtors.map((d) => (
                <tr key={d.customerId}>
                  <td><strong>{d.customerName}</strong></td>
                  <td className={styles.muted}>{d.phone || "—"}</td>
                  <td className={styles.num}>{d.invoiceCount}</td>
                  <td className={styles.num}>
                    {d.creditLimit != null ? formatNaira(d.creditLimit) : "—"}
                  </td>
                  <td className={`${styles.num} ${styles.kpiDanger}`}>
                    <strong>{formatNaira(d.debt)}</strong>
                  </td>
                  <td className={styles.num}>{d.oldestDueDays ?? "—"}</td>
                  <td>
                    <Link href={`/customers/${d.customerId}`} className={styles.link}>
                      Open
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
