"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bell } from "lucide-react";
import styles from "./NotificationBell.module.css";

type Notification = {
  id: string;
  type: string;
  title: string;
  message: string;
  link: string | null;
  readAt: string | null;
  createdAt: string;
};

const POLL_MS = 60_000; // refresh every minute

export default function NotificationBell() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  async function load() {
    setLoading(true);
    try {
      const res = await fetch("/api/notifications?limit=20");
      const json = await res.json();
      setRows(json.data?.rows ?? []);
      setUnreadCount(json.data?.unreadCount ?? 0);
    } catch {
      // silent
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    const t = setInterval(load, POLL_MS);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Close on outside click
  useEffect(() => {
    if (!open) return;
    function onDoc(e: MouseEvent) {
      if (!wrapRef.current) return;
      if (!wrapRef.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open]);

  async function markAllRead() {
    await fetch("/api/notifications/mark-all-read", { method: "POST" });
    await load();
  }

  async function openNotification(n: Notification) {
    if (!n.readAt) {
      await fetch(`/api/notifications/${n.id}/read`, { method: "POST" });
      setRows((rs) =>
        rs.map((x) => (x.id === n.id ? { ...x, readAt: new Date().toISOString() } : x))
      );
      setUnreadCount((c) => Math.max(0, c - 1));
    }
    if (n.link) {
      setOpen(false);
      router.push(n.link);
    }
  }

  function timeAgo(iso: string) {
    const s = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
    if (s < 60) return `${s}s ago`;
    if (s < 3600) return `${Math.floor(s / 60)}m ago`;
    if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
    return `${Math.floor(s / 86400)}d ago`;
  }

  return (
    <div className={styles.wrap} ref={wrapRef}>
      <button
        className={styles.bell}
        onClick={() => setOpen((o) => !o)}
        aria-label={`Notifications${unreadCount > 0 ? ` (${unreadCount} unread)` : ""}`}
        title="Notifications"
      >
        <Bell size={16} />
        {unreadCount > 0 && (
          <span className={styles.badge}>{unreadCount > 99 ? "99+" : unreadCount}</span>
        )}
      </button>

      {open && (
        <div className={styles.panel}>
          <div className={styles.panelHeader}>
            <div className={styles.panelTitle}>
              Notifications
              {unreadCount > 0 && (
                <span className={styles.panelCount}>{unreadCount} new</span>
              )}
            </div>
            {unreadCount > 0 && (
              <button className={styles.markBtn} onClick={markAllRead}>
                Mark all read
              </button>
            )}
          </div>

          <div className={styles.list}>
            {loading && rows.length === 0 && (
              <div className={styles.empty}>Loading…</div>
            )}
            {!loading && rows.length === 0 && (
              <div className={styles.empty}>You have no notifications.</div>
            )}
            {rows.map((n) => (
              <div
                key={n.id}
                className={`${styles.item} ${!n.readAt ? styles.unread : ""}`}
                onClick={() => openNotification(n)}
                role="button"
                tabIndex={0}
              >
                <div className={styles.itemTop}>
                  <div className={styles.itemTitle}>{n.title}</div>
                  <div className={styles.itemTime}>{timeAgo(n.createdAt)}</div>
                </div>
                <div className={styles.itemMsg}>{n.message}</div>
              </div>
            ))}
          </div>

          <div className={styles.footer}>
            <Link href="/notifications" className={styles.footerLink} onClick={() => setOpen(false)}>
              View all
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
