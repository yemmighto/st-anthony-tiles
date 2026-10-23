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
  Menu,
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
  X,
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
      { href: "/admin/showroom", label: "Showroom", icon: ShoppingBag },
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
      { href: "/customers", label: "Customers", icon: Users },
      { href: "/shifts", label: "Shifts", icon: Clock },
    ],
  },
  {
    label: "Wholesale",
    items: [
      { href: "/orders", label: "Orders", icon: Truck },
    ],
  },
  {
    label: "Purchasing",
    items: [
      { href: "/suppliers", label: "Suppliers", icon: Building2 },
      { href: "/purchases", label: "Purchases", icon: ShoppingBag },
      { href: "/transfers", label: "Transfers", icon: Truck },
    ],
  },
  {
    label: "Services",
    items: [
      { href: "/admin/services/trips", label: "Trips", icon: Receipt },
      { href: "/admin/services/trucks", label: "Trucks", icon: Truck },
      { href: "/admin/services/drivers", label: "Drivers", icon: Users },
      { href: "/admin/services/reports", label: "Reports", icon: BarChart3 },
    ],
  },
  {
    label: "Returns",
    items: [
      { href: "/returns", label: "Customer Returns", icon: Undo2 },
      { href: "/supplier-returns", label: "Supplier Returns", icon: RotateCcw },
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
  business,
  children,
}: {
  user: { name: string; email: string };
  business: { name: string; logoUrl: string | null; abbreviation: string | null };
  children: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  // Restore desktop collapse preference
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

  // Close mobile drawer on route change
  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  // Close mobile drawer with Escape key
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setMobileOpen(false);
    }
    if (mobileOpen) {
      window.addEventListener("keydown", onKey);
      return () => window.removeEventListener("keydown", onKey);
    }
  }, [mobileOpen]);

  // Prevent body scroll while mobile drawer is open
  useEffect(() => {
    if (mobileOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [mobileOpen]);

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
      {/* Mobile overlay — click to close drawer */}
      {mobileOpen && (
        <div
          className={styles.overlay}
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside
        className={`${styles.sidebar} ${collapsed ? styles.collapsed : ""} ${
          mobileOpen ? styles.mobileOpen : ""
        }`}
      >
        <div className={styles.sidebarHeader}>
          <div className={styles.brand}>
            {business.logoUrl ? (
              <>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={business.logoUrl} alt={business.name} />
                {business.abbreviation && (
                  <span className={styles.brandText}>{business.abbreviation}</span>
                )}
              </>
            ) : (
              business.name
            )}
          </div>
          {/* Desktop: collapse/expand toggle */}
          <button
            className={`${styles.toggleBtn} ${styles.desktopOnly}`}
            onClick={() => setCollapsed((c) => !c)}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {collapsed ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}
          </button>
          {/* Mobile: close drawer */}
          <button
            className={`${styles.toggleBtn} ${styles.mobileOnly}`}
            onClick={() => setMobileOpen(false)}
            title="Close menu"
            aria-label="Close menu"
          >
            <X size={16} />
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
                    onClick={() => setMobileOpen(false)}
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
          <div className={styles.topbarLeft}>
            {/* Hamburger — mobile only */}
            <button
              className={`${styles.hamburger} ${styles.mobileOnly}`}
              onClick={() => setMobileOpen(true)}
              title="Open menu"
              aria-label="Open menu"
            >
              <Menu size={20} />
            </button>
            <div className={styles.topbarUser}>
              <span className={styles.userName}>{user.name}</span>
              <span className={styles.userEmail}>{user.email}</span>
            </div>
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
