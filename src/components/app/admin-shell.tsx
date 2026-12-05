"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ArrowUpRight,
  BarChart3,
  BookOpen,
  Building2,
  ScrollText,
  LayoutDashboard,
  Menu as MenuIcon,
  MonitorSmartphone,
  Palette,
  Plus,
  Settings,
  Store,
  Users,
  X,
} from "lucide-react";
import { logoutAction } from "@/app/giris/actions";
import { cn } from "@/lib/utils";

/**
 * Yönetim ekranlarının ortak kabuğu (cross-brow yönetim dili): sabit koyu yan menü, grup etiketleri,
 * yapışkan üst çubuk. Mobilde yan menü soldan açılan çekmeceye dönüşür.
 */
const ICONS = {
  dashboard: LayoutDashboard,
  menu: BookOpen,
  branch: Building2,
  staff: Users,
  settings: Settings,
  store: Store,
  plus: Plus,
  screen: MonitorSmartphone,
  chart: BarChart3,
  audit: ScrollText,
  palette: Palette,
} as const;

export type AdminIcon = keyof typeof ICONS;

export interface AdminNavItem {
  href: string;
  label: string;
  icon: AdminIcon;
  exact?: boolean;
}

export interface AdminNavGroup {
  label: string;
  items: AdminNavItem[];
}

function isActive(pathname: string, item: AdminNavItem) {
  return item.exact ? pathname === item.href : pathname === item.href || pathname.startsWith(`${item.href}/`);
}

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toLocaleUpperCase("tr"))
    .join("");
}

export function AdminShell({
  product,
  title,
  groups,
  user,
  externalLink,
  children,
}: {
  /** Yan menüde markanın altındaki küçük etiket: "YÖNETİM", "PLATFORM". */
  product: string;
  /** Restoran adı vb.; üst çubukta ve marka altında görünür. */
  title?: string | null;
  groups: AdminNavGroup[];
  user: { name: string; email: string };
  externalLink?: { href: string; label: string };
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  // Sayfa değişince mobil çekmeceyi kapat
  // eslint-disable-next-line react-hooks/set-state-in-effect -- yol değişimine tepki
  useEffect(() => setOpen(false), [pathname]);

  // En uzun eşleşen bağlantı etkin sayılır (ör. /panel/subeler/x → "Şubeler")
  const all = groups.flatMap((g) => g.items.map((item) => ({ group: g.label, item })));
  const current = all
    .filter(({ item }) => isActive(pathname, item))
    .sort((a, b) => b.item.href.length - a.item.href.length)[0];

  return (
    <div className="grid min-h-svh bg-background md:grid-cols-[248px_minmax(0,1fr)]">
      {open && (
        <button
          type="button"
          aria-label="Menüyü kapat"
          className="fixed inset-0 z-30 bg-[#0f1116]/45 md:hidden"
          onClick={() => setOpen(false)}
        />
      )}
      <aside
        id="admin-sidebar"
        className={cn(
          "fixed inset-y-0 left-0 z-40 flex w-[260px] flex-col overflow-y-auto bg-sidebar px-3.5 py-5 text-sidebar-foreground transition-transform duration-200",
          "md:sticky md:top-0 md:h-svh md:w-auto md:translate-x-0",
          open ? "translate-x-0 shadow-[20px_0_60px_rgba(0,0,0,.3)]" : "-translate-x-full",
        )}
      >
        <div className="flex items-start justify-between">
          <Link href={groups[0]?.items[0]?.href ?? "/"} className="flex items-center gap-3 px-2 pb-6 text-white">
            <span className="grid size-8 place-items-center rounded-lg bg-iris font-heading text-base font-bold">M</span>
            <span className="min-w-0">
              <strong className="block font-heading text-[15px] font-bold tracking-tight">Menüce</strong>
              <small className="block font-mono text-[9px] tracking-[0.14em] text-[#6f7685]">{product}</small>
            </span>
          </Link>
          <button
            type="button"
            className="grid size-8 place-items-center rounded-md text-[#8e95a2] hover:text-white md:hidden"
            aria-label="Menüyü kapat"
            onClick={() => setOpen(false)}
          >
            <X className="size-4" />
          </button>
        </div>

        {title && (
          <div className="mx-1 mb-2 truncate rounded-md border border-sidebar-border px-2.5 py-2 text-xs text-[#cfd3dc]" title={title}>
            {title}
          </div>
        )}

        <nav aria-label="Yönetim menüsü" className="flex flex-col gap-0.5">
          {groups.map((g) => (
            <div key={g.label} className="flex flex-col gap-0.5">
              <span className="px-2.5 pt-4 pb-1.5 font-mono text-[9px] tracking-[0.12em] text-[#5d6371]">{g.label}</span>
              {g.items.map((item) => {
                const Icon = ICONS[item.icon];
                const active = current?.item.href === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex items-center gap-2.5 rounded-[7px] px-2.5 py-2 text-[13px] font-medium transition-colors",
                      active ? "bg-sidebar-accent text-white" : "hover:bg-[#1f222a] hover:text-[#e7e9ee]",
                    )}
                  >
                    <Icon className={cn("size-4", active ? "text-iris" : "text-[#6f7685]")} aria-hidden />
                    {item.label}
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="mt-auto grid gap-3 border-t border-sidebar-border pt-5">
          {externalLink && (
            <a
              href={externalLink.href}
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-1 px-2.5 text-xs text-[#8e95a2] hover:text-white"
            >
              {externalLink.label}
              <ArrowUpRight className="size-3.5" aria-hidden />
            </a>
          )}
          <div className="flex min-w-0 items-center gap-2.5 px-1.5">
            <span className="grid size-[30px] flex-none place-items-center rounded-full bg-[#2a2d38] text-xs font-bold text-[#cfd3dc]">
              {initials(user.name)}
            </span>
            <span className="min-w-0">
              <strong className="block truncate text-xs text-[#e7e9ee]">{user.name}</strong>
              <small className="block truncate text-[10px] text-[#6f7685]">{user.email}</small>
            </span>
          </div>
          <form action={logoutAction}>
            <button
              type="submit"
              className="w-full rounded-[7px] border border-[#2b2e37] p-2 text-xs text-sidebar-foreground transition-colors hover:border-[#454a57] hover:text-white"
            >
              Çıkış yap
            </button>
          </form>
        </div>
      </aside>

      <div className="flex min-w-0 flex-col">
        <header className="sticky top-0 z-20 flex h-[58px] items-center gap-3.5 border-b border-border bg-background/90 px-4 backdrop-blur md:px-8">
          <button
            type="button"
            className="grid size-9 place-items-center rounded-[7px] border border-input bg-card md:hidden"
            aria-label="Menüyü aç"
            aria-controls="admin-sidebar"
            aria-expanded={open}
            onClick={() => setOpen(true)}
          >
            <MenuIcon className="size-4" />
          </button>
          <div className="flex min-w-0 items-center gap-2 text-xs text-muted-foreground">
            {current ? (
              <>
                <span className="hidden sm:inline">{current.group.toLocaleLowerCase("tr").replace(/^./, (c) => c.toLocaleUpperCase("tr"))}</span>
                <span className="hidden text-[#c0c4ca] sm:inline">/</span>
                <strong className="truncate font-semibold text-foreground">{current.item.label}</strong>
              </>
            ) : null}
          </div>
        </header>
        <main className="w-full flex-1 px-4 pt-7 pb-16 md:px-8">
          <div className="max-w-[1200px]">{children}</div>
        </main>
      </div>
    </div>
  );
}
