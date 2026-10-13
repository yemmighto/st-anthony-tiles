import Link from "next/link";
import { prisma } from "@/lib/db";
import { requirePagePermission } from "@/lib/rbac-server";
import { getPayables } from "@/lib/reports";
import { formatNaira } from "@/lib/utils";
import styles from "../reports.module.css";
import ExportTableButton from "@/components/ExportTableButton";

export default async function PayablesReportPage() {
  const ctx = await requirePagePermission("reports.view");
  const payables = await getPayables(prisma, ctx.session.businessId);

  const total = payables.reduce((s, p) => s + p.owed, 0);

  return (
    <div className={styles.reportPage}>
      <div className={styles.reportHeader}>
        <div>
          <Link href="/reports" className={styles.back}>← Reports</Link>
          <h1 className={styles.title}>Supplier payables</h1>
          <p className={styles.subtitle}>
            {payables.length} supplier{payables.length === 1 ? "" : "s"} with outstanding balance
          </p>
        </div>
        <ExportTableButton tableId="payables" filename="supplier-payables" />
      </div>

      <div className={styles.kpis}>
        <div className={styles.kpi}>
          <div className={styles.kpiLabel}>Total owing to suppliers</div>
          <div className={`${styles.kpiValue} ${total > 0 ? styles.kpiWarning : ""}`}>
            {formatNaira(total)}
          </div>
        </div>
        <div className={styles.kpi}>
          <div className={styles.kpiLabel}>Suppliers owing</div>
          <div className={styles.kpiValue}>{payables.length}</div>
        </div>
      </div>

      {payables.length === 0 ? (
        <div className={styles.emptyState}>No outstanding supplier balances. 🎉</div>
      ) : (
        <table className={styles.table} data-export-table="payables">
          <thead>
            <tr>
              <th>Supplier</th>
              <th>Phone</th>
              <th className={styles.num}>Open receipts</th>
              <th className={styles.num}>Amount owing</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {payables.map((p) => (
              <tr key={p.supplierId}>
                <td><strong>{p.supplierName}</strong></td>
                <td className={styles.muted}>{p.phone || "—"}</td>
                <td className={styles.num}>{p.receiptCount}</td>
                <td className={styles.num}>
                  <strong>{formatNaira(p.owed)}</strong>
                </td>
                <td>
                  <Link href={`/suppliers/${p.supplierId}`} className={styles.link}>
                    Open
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
