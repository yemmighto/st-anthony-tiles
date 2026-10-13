import Link from "next/link";
import { prisma } from "@/lib/db";
import { requirePagePermission } from "@/lib/rbac-server";
import { getSalesByBranch, getSalesByDay, lastNDaysRange } from "@/lib/reports";
import { formatNaira } from "@/lib/utils";
import styles from "../reports.module.css";
import ExportTableButton from "@/components/ExportTableButton";

export default async function SalesReportPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string; locationId?: string }>;
}) {
  const ctx = await requirePagePermission("reports.view");
  const sp = await searchParams;

  const defaultRange = lastNDaysRange(30);
  const from = sp.from ? new Date(sp.from) : defaultRange.from;
  const to = sp.to ? new Date(sp.to + "T23:59:59") : defaultRange.to;
  const range = { from, to };

  const locationFilter =
    sp.locationId && ctx.locationIds.includes(sp.locationId)
      ? [sp.locationId]
      : ctx.locationIds;

  const [byDay, byBranch, locations] = await Promise.all([
    getSalesByDay(prisma, ctx.session.businessId, locationFilter, range),
    getSalesByBranch(prisma, ctx.session.businessId, locationFilter, range),
    prisma.location.findMany({
      where: { businessId: ctx.session.businessId, id: { in: ctx.locationIds } },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
  ]);

  const totalSales = byDay.reduce((s, d) => s + d.total, 0);
  const totalCount = byDay.reduce((s, d) => s + d.count, 0);
  const avgTicket = totalCount > 0 ? totalSales / totalCount : 0;
  const maxDaily = Math.max(1, ...byDay.map((d) => d.total));

  const fromStr = from.toISOString().slice(0, 10);
  const toStr = to.toISOString().slice(0, 10);

  return (
    <div className={styles.reportPage}>
      <div className={styles.reportHeader}>
        <div>
          <Link href="/reports" className={styles.back}>← Reports</Link>
          <h1 className={styles.title}>Sales report</h1>
          <p className={styles.subtitle}>
            {fromStr} to {toStr} · {locationFilter.length} branch
            {locationFilter.length === 1 ? "" : "es"}
          </p>
        </div>
      </div>

      <form method="get" className={styles.filters}>
        <label className={styles.muted}>From</label>
        <input className={styles.input} type="date" name="from" defaultValue={fromStr} />
        <label className={styles.muted}>To</label>
        <input className={styles.input} type="date" name="to" defaultValue={toStr} />
        <select className={styles.select} name="locationId" defaultValue={sp.locationId || ""}>
          <option value="">All branches</option>
          {locations.map((l) => (
            <option key={l.id} value={l.id}>{l.name}</option>
          ))}
        </select>
        <button type="submit" className={styles.primaryBtn}>Apply</button>
      </form>

      <div className={styles.kpis}>
        <div className={styles.kpi}>
          <div className={styles.kpiLabel}>Total sales</div>
          <div className={styles.kpiValue}>{formatNaira(totalSales)}</div>
        </div>
        <div className={styles.kpi}>
          <div className={styles.kpiLabel}>Transactions</div>
          <div className={styles.kpiValue}>{totalCount}</div>
        </div>
        <div className={styles.kpi}>
          <div className={styles.kpiLabel}>Avg ticket</div>
          <div className={styles.kpiValue}>{formatNaira(avgTicket)}</div>
        </div>
      </div>

      <div className={styles.pnl} style={{ marginBottom: 16 }}>
        <div className={styles.pnlHeader} style={{ marginBottom: 8 }}>Daily sales</div>
        {byDay.every((d) => d.total === 0) ? (
          <div className={styles.emptyState}>No sales in this period.</div>
        ) : (
          <>
            <div style={{ display: "flex", alignItems: "flex-end", gap: 3, height: 140, paddingTop: 8 }}>
              {byDay.map((d) => (
                <div
                  key={d.day}
                  title={`${d.day}: ${formatNaira(d.total)} (${d.count})`}
                  style={{
                    flex: 1,
                    background: "var(--color-primary)",
                    height: `${Math.max(2, (d.total / maxDaily) * 100)}%`,
                    borderRadius: "3px 3px 0 0",
                    minHeight: 2,
                  }}
                />
              ))}
            </div>
            <div style={{ display: "flex", gap: 3, marginTop: 4, fontSize: 9, color: "var(--color-text-muted)" }}>
              {byDay.map((d) => (
                <div key={d.day} style={{ flex: 1, textAlign: "center", overflow: "hidden" }}>
                  {d.day.slice(5)}
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      <div style={{ marginBottom: 16 }}>
        <h2 style={{ fontSize: 13, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--color-text-muted)", marginBottom: 8 }}>
          Branch breakdown
        </h2>
        {byBranch.length === 0 ? (
          <div className={styles.emptyState}>No sales in this period.</div>
        ) : (
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Branch</th>
                <th className={styles.num}>Transactions</th>
                <th className={styles.num}>Total sales</th>
              </tr>
            </thead>
            <tbody>
              {byBranch.map((b) => (
                <tr key={b.locationId}>
                  <td>
                    <Link href={`/sales?locationId=${b.locationId}`} className={styles.link}>
                      {b.locationName}
                    </Link>
                  </td>
                  <td className={styles.num}>{b.count}</td>
                  <td className={styles.num}><strong>{formatNaira(b.total)}</strong></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
          <h2 style={{ fontSize: 13, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--color-text-muted)", margin: 0 }}>
            Daily detail
          </h2>
          <ExportTableButton tableId="sales-daily" filename="sales-report" />
        </div>
        <table className={styles.table} data-export-table="sales-daily">
          <thead>
            <tr>
              <th>Date</th>
              <th className={styles.num}>Transactions</th>
              <th className={styles.num}>Total</th>
            </tr>
          </thead>
          <tbody>
            {byDay.filter((d) => d.total > 0).map((d) => (
              <tr key={d.day}>
                <td>{d.day}</td>
                <td className={styles.num}>{d.count}</td>
                <td className={styles.num}>{formatNaira(d.total)}</td>
              </tr>
            ))}
            {byDay.filter((d) => d.total > 0).length === 0 && (
              <tr>
                <td colSpan={3} className={styles.muted}>No sales in this period.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
