import Link from "next/link";
import { requirePagePermission } from "@/lib/rbac-server";
import styles from "./reports.module.css";

export default async function ServicesReportsPage() {
  await requirePagePermission("services.reports.view");

  const REPORTS = [
    {
      href: "/admin/services/reports/trip-pl",
      title: "Trip P&L",
      desc: "Full per-trip breakdown — revenue, all costs, gross profit, paid/balance. Filterable by date, truck, driver, and status. CSV export.",
    },
    {
      href: "/admin/services/reports/monthly",
      title: "Monthly Services Section",
      desc: "One month at a time — total revenue, driver salaries, dispatch fees, manager fees, fuel, other trip costs, non-recurrent expenses (tyres, services, repairs), and net profit.",
    },
    {
      href: "/admin/services/reports/per-truck",
      title: "Per-Truck Performance",
      desc: "Revenue, profit, and cumulative expenses per truck. Ranking identifies which truck makes money vs which one drains it.",
    },
    {
      href: "/admin/services/reports/cross-section",
      title: "Cross-Section Business P&L",
      desc: "Retail (POS) + Distributor (Wholesale) + Services (Truck Rental) combined for a chosen month. Business-wide profit summary.",
    },
  ];

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div>
          <h1 className={styles.title}>Services Reports</h1>
          <p className={styles.subtitle}>
            Financial reporting for the truck rental section
          </p>
        </div>
        <Link href="/admin/services/trips" className={styles.secondaryBtn}>
          ← Back to Trips
        </Link>
      </div>

      <div className={styles.cardGrid}>
        {REPORTS.map((r) => (
          <Link key={r.href} href={r.href} className={styles.reportCard}>
            <h2 className={styles.reportCardTitle}>{r.title}</h2>
            <p className={styles.reportCardDesc}>{r.desc}</p>
            <span className={styles.reportCardAction}>Open →</span>
          </Link>
        ))}
      </div>
    </div>
  );
}
