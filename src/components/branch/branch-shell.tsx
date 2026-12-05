"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ConciergeBell, LayoutDashboard, LogOut, Wallet } from "lucide-react";
import { logoutAction } from "@/app/giris/actions";
import { cn } from "@/lib/utils";
import { LiveEvents } from "./live-events";

const ICONS = { garson: ConciergeBell, kasa: Wallet } as const;

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toLocaleUpperCase("tr"))
    .join("");
}

/**
 * Garson ve kasa ekranlarının çerçevesi: yönetim panelinin koyu tonunda tek bir üst çubuk
 * (şube, ekran geçişi, canlı bağlantı, kullanıcı). Tablet ve telefonda dokunmaya uygun.
 */
export function BranchShell({
  branchId,
  branchName,
  restaurantName,
  user,
  screens,
  showPanel,
  children,
}: {
  branchId: string;
  branchName: string;
  restaurantName: string | null;
  user: { name: string };
  screens: { key: keyof typeof ICONS; label: string }[];
  showPanel: boolean;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  return (
    <div className="flex min-h-svh flex-col bg-background">
      <header className="sticky top-0 z-30 bg-sidebar text-sidebar-foreground">
        <div className="mx-auto flex h-[58px] max-w-[1400px] items-center gap-3 px-3 sm:px-5">
          <Link href={`/sube/${branchId}/${screens[0]?.key ?? "garson"}`} className="flex min-w-0 items-center gap-2.5">
            <span className="grid size-8 flex-none place-items-center rounded-lg bg-iris font-heading text-base font-bold text-white">M</span>
            <span className="min-w-0 leading-tight">
              <strong className="block truncate font-heading text-[15px] font-bold tracking-tight text-white">{branchName}</strong>
              {restaurantName && <small className="hidden truncate text-[11px] text-[#7d8492] sm:block">{restaurantName}</small>}
            </span>
          </Link>

          {screens.length > 1 && (
            <nav aria-label="Şube ekranları" className="ml-1 flex gap-1 rounded-[9px] bg-[#1f222a] p-1 sm:ml-4">
              {screens.map((s) => {
                const href = `/sube/${branchId}/${s.key}`;
                const active = pathname === href || pathname.startsWith(`${href}/`);
                const Icon = ICONS[s.key];
                return (
                  <Link
                    key={s.key}
                    href={href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex min-h-9 items-center gap-2 rounded-[6px] px-3 text-[13px] font-semibold transition-colors",
                      active ? "bg-[#2c3040] text-white" : "text-[#8e95a2] hover:text-white",
                    )}
                  >
                    <Icon className={cn("size-4", active ? "text-iris" : "")} aria-hidden />
                    <span className="hidden min-[420px]:inline">{s.label}</span>
                  </Link>
                );
              })}
            </nav>
          )}

          <div className="ml-auto flex items-center gap-2">
            <LiveEvents branchId={branchId} tone="dark" />
            {showPanel && (
              <Link
                href="/panel"
                className="hidden min-h-9 items-center gap-1.5 rounded-[7px] border border-[#2b2e37] px-3 text-xs font-semibold text-[#cfd3dc] hover:border-[#454a57] hover:text-white md:flex"
              >
                <LayoutDashboard className="size-3.5" aria-hidden />
                Panel
              </Link>
            )}
            <span
              className="hidden size-8 flex-none place-items-center rounded-full bg-[#2a2d38] text-xs font-bold text-[#cfd3dc] sm:grid"
              title={user.name}
              aria-hidden
            >
              {initials(user.name)}
            </span>
            <form action={logoutAction}>
              <button
                type="submit"
                className="grid size-9 place-items-center rounded-[7px] text-[#8e95a2] hover:bg-[#1f222a] hover:text-white"
                aria-label={`Çıkış yap (${user.name})`}
                title="Çıkış yap"
              >
                <LogOut className="size-4" />
              </button>
            </form>
          </div>
        </div>
      </header>
      <div className="mx-auto flex w-full max-w-[1400px] flex-1 flex-col">{children}</div>
    </div>
  );
}

/** Şube ekranlarında sekme benzeri bölüm seçici (açık rozet sayısıyla). */
export function Segmented({
  items,
}: {
  items: { href: string; label: string; count?: number; active: boolean }[];
}) {
  return (
    <nav className="flex w-fit gap-1 rounded-[9px] bg-[#e9ebef] p-1">
      {items.map((i) => (
        <Link
          key={i.href}
          href={i.href}
          aria-current={i.active ? "page" : undefined}
          className={cn(
            "flex min-h-9 items-center gap-2 rounded-[6px] px-3.5 text-[13px] font-semibold transition-colors",
            i.active ? "bg-card text-foreground shadow-[0_1px_2px_rgba(20,22,27,.08)]" : "text-[#6f7782] hover:text-foreground",
          )}
        >
          {i.label}
          {i.count !== undefined && (
            <span
              className={cn(
                "min-w-5 rounded-full px-1.5 text-center font-mono text-[10px] leading-5",
                i.active ? "bg-iris-soft text-iris-foreground" : "bg-[#dcdfe5] text-[#59606b]",
              )}
            >
              {i.count}
            </span>
          )}
        </Link>
      ))}
    </nav>
  );
}
