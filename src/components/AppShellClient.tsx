"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ArrowLeftRight,
  Award,
  BarChart3,
  Boxes,
  Building2,
  ClipboardCheck,
  Clock,
  History,
  LayoutDashboard,
  LogOut,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  Receipt,
  RotateCcw,
  Settings,
  Shield,
  ShoppingBag,
  ShoppingCart,
  Store,
  Tag,
  Truck,
  Undo2,
  Users,
  Wallet,
} from "lucide-react";
import styles from "./AppShell.module.css";
import NotificationBell from "./NotificationBell";

type IconType = React.ComponentType<{ className?: string; size?: number | string }>;

type NavItem = {
  href: string;
  label: string;
  icon: IconType;
};

type NavGroup = {
  label: string;
  items: NavItem[];
};

const NAV: NavGroup[] = [
  {
    label: "Overview",
    items: [{ href: "/dashboard", label: "Dashboard", icon: LayoutDashboard }],
  },
  {
    label: "Catalogue",
    items: [
      { href: "/admin/products", label: "Products", icon: Package },
      { href: "/admin/categories", label: "Categories", icon: Tag },
      { href: "/admin/brands", label: "Brands", icon: Award },
    ],
  },
  {
    label: "Inventory",
    items: [
      { href: "/inventory", label: "Stock Levels", icon: Boxes },
      { href: "/inventory/movements", label: "Stock Ledger", icon: ArrowLeftRight },
      { href: "/stock-counts", label: "Stock Counts", icon: ClipboardCheck },
    ],
  },
  {
    label: "Sales",
    items: [
      { href: "/pos", label: "Point of Sale", icon: ShoppingCart },
      { href: "/sales", label: "Sales List", icon: Receipt },
      { href: "/returns", label: "Customer Returns", icon: RotateCcw },
      { href: "/customers", label: "Customers", icon: Users },
      { href: "/shifts", label: "Shifts", icon: Clock },
    ],
  },
  {
    label: "Purchasing",
    items: [
      { href: "/purchases", label: "Purchases", icon: ShoppingBag },
      { href: "/suppliers", label: "Suppliers", icon: Building2 },
      { href: "/supplier-returns", label: "Supplier Returns", icon: Undo2 },
      { href: "/transfers", label: "Transfers", icon: Truck },
    ],
  },
  {
    label: "Finance",
    items: [
      { href: "/expenses", label: "Expenses", icon: Wallet },
      { href: "/reports", label: "Reports", icon: BarChart3 },
    ],
  },
  {
    label: "Administration",
    items: [
      { href: "/admin/users", label: "Users", icon: Users },
      { href: "/admin/roles", label: "Roles", icon: Shield },
      { href: "/admin/branches", label: "Branches", icon: Store },
      { href: "/admin/audit", label: "Audit Log", icon: History },
      { href: "/admin/settings", label: "Settings", icon: Settings },
    ],
  },
];

export default function AppShellClient({
  user,
  children,
}: {
  user: { name: string; email: string };
  children: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    setMounted(true);
    try {
      const stored = localStorage.getItem("sidebar-collapsed");
      if (stored === "true") setCollapsed(true);
    } catch {}
  }, []);

  useEffect(() => {
    if (!mounted) return;
    try {
      localStorage.setItem("sidebar-collapsed", String(collapsed));
    } catch {}
  }, [collapsed, mounted]);

  async function logout() {
    setLoggingOut(true);
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  function isActive(href: string) {
    if (href === "/dashboard") return pathname === "/dashboard";
    return pathname === href || pathname.startsWith(href + "/");
  }

  return (
    <div className={styles.layout}>
      <aside className={`${styles.sidebar} ${collapsed ? styles.collapsed : ""}`}>
        <div className={styles.sidebarHeader}>
          <div className={styles.brand}>ST ANTHONY</div>
          <button
            className={styles.toggleBtn}
            onClick={() => setCollapsed((c) => !c)}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {collapsed ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}
          </button>
        </div>

        <nav className={styles.nav}>
          {NAV.map((group) => (
            <div key={group.label} className={styles.navGroup}>
              <div className={styles.navGroupLabel}>{group.label}</div>
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = isActive(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`${styles.navItem} ${active ? styles.navItemActive : ""}`}
                    title={collapsed ? item.label : undefined}
                  >
                    <span className={styles.navIcon}>
                      <Icon size={16} />
                    </span>
                    <span className={styles.navLabel}>{item.label}</span>
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>
      </aside>

      <div className={styles.main}>
        <header className={styles.topbar}>
          <div className={styles.topbarUser}>
            <span className={styles.userName}>{user.name}</span>
            <span className={styles.userEmail}>{user.email}</span>
          </div>
          <div className={styles.topbarActions}>
            <NotificationBell />
            <button className={styles.logout} onClick={logout} disabled={loggingOut}>
              <LogOut size={14} />
              <span>{loggingOut ? "Signing out…" : "Sign out"}</span>
            </button>
          </div>
        </header>

        <main className={styles.content}>{children}</main>
      </div>
    </div>
  );
}
