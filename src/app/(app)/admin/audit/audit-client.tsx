"use client";

import { useEffect, useState } from "react";
import styles from "./audit.module.css";

type AuditRow = {
  id: string;
  action: string;
  entityType: string;
  entityId: string | null;
  reason: string | null;
  ipAddress: string | null;
  userAgent: string | null;
  beforeData: unknown;
  afterData: unknown;
  createdAt: string;
  user: { id: string; name: string; email: string } | null;
};

type AuditResponse = {
  rows: AuditRow[];
  total: number;
  page: number;
  pageSize: number;
  pages: number;
  filters: {
    actions: string[];
    entityTypes: string[];
  };
};

export default function AuditClient() {
  const [data, setData] = useState<AuditResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<AuditRow | null>(null);

  const [q, setQ] = useState("");
  const [action, setAction] = useState("");
  const [entityType, setEntityType] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);

  async function load() {
    setLoading(true);
    setError(null);
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (action) params.set("action", action);
    if (entityType) params.set("entityType", entityType);
    if (from) params.set("from", from);
    if (to) params.set("to", to);
    params.set("page", String(page));
    params.set("pageSize", "50");

    try {
      const res = await fetch(`/api/audit-logs?${params.toString()}`);
      const json = await res.json();
      if (!res.ok) {
        setError(json?.error?.message || "Failed to load audit log");
        setData(null);
      } else {
        setData(json.data);
      }
    } catch {
      setError("Network error");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const t = setTimeout(load, 200);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, action, entityType, from, to, page]);

  function badgeClass(a: string) {
    if (a.startsWith("auth.")) return styles.badgeAuth;
    if (a.includes("create") || a.includes("open")) return styles.badgeCreate;
    if (a.includes("update") || a.includes("edit") || a.includes("approve") || a.includes("receive") || a.includes("dispatch")) return styles.badgeUpdate;
    if (a.includes("delete") || a.includes("reject") || a.includes("reverse") || a.includes("void")) return styles.badgeDelete;
    if (a.startsWith("sale.")) return styles.badgeSale;
    return styles.badgeDefault;
  }

  function fmtDate(iso: string) {
    return new Date(iso).toLocaleString("en-NG", {
      year: "numeric",
      month: "short",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  }

  const actions = data?.filters.actions ?? [];
  const entityTypes = data?.filters.entityTypes ?? [];

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div>
          <h1 className={styles.title}>Audit log</h1>
          <p className={styles.subtitle}>
            {loading ? "Loading…" : `${data?.total ?? 0} entr${(data?.total ?? 0) === 1 ? "y" : "ies"} — append-only`}
          </p>
        </div>
      </div>

      <div className={styles.filters}>
        <input
          className={styles.search}
          placeholder="Search action, entity, id or reason…"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setPage(1);
          }}
        />
        <select
          className={styles.select}
          value={action}
          onChange={(e) => {
            setAction(e.target.value);
            setPage(1);
          }}
        >
          <option value="">All actions</option>
          {actions.map((a) => (
            <option key={a} value={a}>
              {a}
            </option>
          ))}
        </select>
        <select
          className={styles.select}
          value={entityType}
          onChange={(e) => {
            setEntityType(e.target.value);
            setPage(1);
          }}
        >
          <option value="">All entities</option>
          {entityTypes.map((e) => (
            <option key={e} value={e}>
              {e}
            </option>
          ))}
        </select>
        <input
          type="date"
          className={styles.dateInput}
          value={from}
          onChange={(e) => {
            setFrom(e.target.value);
            setPage(1);
          }}
          placeholder="From"
        />
        <input
          type="date"
          className={styles.dateInput}
          value={to}
          onChange={(e) => {
            setTo(e.target.value);
            setPage(1);
          }}
          placeholder="To"
        />
        {(q || action || entityType || from || to) && (
          <button
            className={styles.secondaryBtn}
            onClick={() => {
              setQ("");
              setAction("");
              setEntityType("");
              setFrom("");
              setTo("");
              setPage(1);
            }}
          >
            Clear
          </button>
        )}
      </div>

      {error && (
        <div
          style={{
            background: "var(--color-danger-bg)",
            color: "var(--color-danger-fg)",
            padding: 12,
            borderRadius: 10,
            marginBottom: 16,
            fontSize: 13,
          }}
        >
          {error}
        </div>
      )}

      {!error && data && data.rows.length === 0 && !loading ? (
        <div className={styles.emptyState}>No audit entries match your filters.</div>
      ) : (
        <table className={styles.table}>
          <thead>
            <tr>
              <th>Time</th>
              <th>User</th>
              <th>Action</th>
              <th>Entity</th>
              <th>Reference</th>
              <th>Reason</th>
            </tr>
          </thead>
          <tbody>
            {data?.rows.map((r) => (
              <tr
                key={r.id}
                onClick={() => setSelected(r)}
                style={{ cursor: "pointer" }}
              >
                <td className={styles.muted} style={{ whiteSpace: "nowrap" }}>
                  {fmtDate(r.createdAt)}
                </td>
                <td>
                  {r.user ? (
                    <>
                      <div className={styles.user}>{r.user.name}</div>
                      <div className={styles.muted}>{r.user.email}</div>
                    </>
                  ) : (
                    <span className={styles.muted}>System</span>
                  )}
                </td>
                <td>
                  <span className={`${styles.badge} ${badgeClass(r.action)}`}>
                    {r.action}
                  </span>
                </td>
                <td className={styles.muted}>{r.entityType}</td>
                <td className={styles.mono}>
                  {r.entityId ? r.entityId.slice(0, 8) + "…" : "—"}
                </td>
                <td className={styles.muted}>{r.reason || "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {data && data.pages > 1 && (
        <div className={styles.pagination}>
          <div className={styles.muted}>
            Showing {(data.page - 1) * data.pageSize + 1}–
            {Math.min(data.page * data.pageSize, data.total)} of {data.total}
          </div>
          <div className={styles.paginationControls}>
            <button
              className={styles.pageBtn}
              disabled={data.page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              ← Prev
            </button>
            <span className={styles.muted}>
              Page {data.page} of {data.pages}
            </span>
            <button
              className={styles.pageBtn}
              disabled={data.page >= data.pages}
              onClick={() => setPage((p) => p + 1)}
            >
              Next →
            </button>
          </div>
        </div>
      )}

      {selected && (
        <>
          <div className={styles.overlay} onClick={() => setSelected(null)} />
          <div className={styles.drawer}>
            <div className={styles.drawerHeader}>
              <div>
                <h2 className={styles.drawerTitle}>{selected.action}</h2>
                <div className={styles.muted}>
                  {selected.entityType}
                  {selected.entityId ? ` · ${selected.entityId}` : ""}
                </div>
              </div>
              <button
                className={styles.closeBtn}
                onClick={() => setSelected(null)}
                title="Close"
              >
                ×
              </button>
            </div>

            <div className={styles.drawerBody}>
              <div className={styles.section}>
                <h3 className={styles.sectionTitle}>Context</h3>
                <div className={styles.field}>
                  <div className={styles.fieldLabel}>Time</div>
                  <div className={styles.fieldValue}>
                    {fmtDate(selected.createdAt)}
                  </div>
                </div>
                <div className={styles.field}>
                  <div className={styles.fieldLabel}>User</div>
                  <div className={styles.fieldValue}>
                    {selected.user
                      ? `${selected.user.name} (${selected.user.email})`
                      : "System"}
                  </div>
                </div>
                {selected.reason && (
                  <div className={styles.field}>
                    <div className={styles.fieldLabel}>Reason</div>
                    <div className={styles.fieldValue}>{selected.reason}</div>
                  </div>
                )}
                {selected.ipAddress && (
                  <div className={styles.field}>
                    <div className={styles.fieldLabel}>IP</div>
                    <div className={styles.fieldValue}>{selected.ipAddress}</div>
                  </div>
                )}
                {selected.userAgent && (
                  <div className={styles.field}>
                    <div className={styles.fieldLabel}>User agent</div>
                    <div className={styles.fieldValue} style={{ fontSize: 11 }}>
                      {selected.userAgent}
                    </div>
                  </div>
                )}
              </div>

              {selected.beforeData != null && (
                <div className={styles.section}>
                  <h3 className={styles.sectionTitle}>Before</h3>
                  <pre className={styles.code}>
                    {JSON.stringify(selected.beforeData, null, 2)}
                  </pre>
                </div>
              )}

              {selected.afterData != null && (
                <div className={styles.section}>
                  <h3 className={styles.sectionTitle}>After</h3>
                  <pre className={styles.code}>
                    {JSON.stringify(selected.afterData, null, 2)}
                  </pre>
                </div>
              )}

              <div className={styles.section}>
                <h3 className={styles.sectionTitle}>Raw entry ID</h3>
                <div className={styles.mono} style={{ fontSize: 12 }}>
                  {selected.id}
                </div>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
