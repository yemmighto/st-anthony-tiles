import { requirePagePermission } from "@/lib/rbac-server";
import Link from "next/link";
import styles from "./reports.module.css";

const REPORTS = [
  {
    href: "/reports/sales",
    title: "Sales report",
    description: "Totals, transactions and breakdowns by branch, day and payment method.",
    permission: "reports.view",
  },
  {
    href: "/reports/profit-loss",
    title: "Profit & loss",
    description: "Net sales, COGS, gross profit, operating expenses and operating result.",
    permission: "reports.profit.view",
  },
  {
    href: "/reports/debtors",
    title: "Customer debtors",
    description: "Open invoices, aging and total outstanding balances per customer.",
    permission: "reports.view",
  },
  {
    href: "/reports/payables",
    title: "Supplier payables",
    description: "Outstanding balances owed to suppliers per goods receipt.",
    permission: "reports.view",
  },
  {
    href: "/reports/inventory",
    title: "Inventory valuation",
    description: "Stock on hand per branch, valued at weighted-average cost.",
    permission: "reports.view",
  },
  {
    href: "/reports/in-transit",
    title: "In-transit stock",
    description:
      "Stock dispatched between branches but not yet received, with aging.",
    permission: "inventory.view",
  },
  {
    href: "/reports/expenses",
    title: "Expense report",
    description: "Approved expenses grouped by category and branch.",
    permission: "reports.view",
  },
  // ── Wholesale (distributor) reports ──
  {
    href: "/reports/orders",
    title: "Wholesale order profit",
    description:
      "Profitability per order — revenue, supplier cost, delivery, gross margin and net cash.",
    permission: "orders.view",
  },
  {
    href: "/reports/cash-position",
    title: "Cash position",
    description:
      "Orders draining cash (paid out more than collected) vs. orders paid in advance.",
    permission: "orders.view",
  },
  {
    href: "/reports/customers",
    title: "Customer performance",
    description:
      "Ranking by profit, revenue, margin and outstanding receivables — with aging.",
    permission: "orders.view",
  },
];

export default async function ReportsHubPage() {
  const ctx = await requirePagePermission("reports.view");

  const visible = REPORTS.filter((r) => ctx.permissions.has(r.permission));

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <h1 className={styles.title}>Reports</h1>
        <p className={styles.subtitle}>Business intelligence and financial summaries</p>
      </div>

      <div className={styles.grid}>
        {visible.map((r) => (
          <Link key={r.href} href={r.href} className={styles.card}>
            <div className={styles.cardTitle}>{r.title}</div>
            <div className={styles.cardDesc}>{r.description}</div>
          </Link>
        ))}
      </div>
    </div>
  );
}
