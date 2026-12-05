"use client";

import { useState, type CSSProperties } from "react";
import { AtSign, Check, Clock, Copy, MapPin, Phone, Wifi } from "lucide-react";
import { cn } from "@/lib/utils";
import type { PublicMenu } from "@/server/services/public/menu";
import { MenuBrowser } from "./menu-browser";
import { menuVars } from "./theme";

/**
 * QR menünün tamamı: kapak/başlık, şube bilgileri, menü gövdesi ve alt bilgi.
 * Herkese açık sayfa ve paneldeki canlı önizleme aynı bileşeni kullanır.
 */
export function MenuView({
  menu,
  preview = false,
  banner,
}: {
  menu: PublicMenu;
  preview?: boolean;
  /** Bilgi kartının altında (masa QR'ında masa ve sipariş bilgisi) */
  banner?: React.ReactNode;
}) {
  const { restaurant, branch, categories } = menu;
  const itemCount = categories.reduce((s, c) => s + c.items.length, 0);

  return (
    <div
      className="flex min-h-full flex-col bg-[var(--m-bg)] text-[var(--m-fg)]"
      style={menuVars(restaurant) as CSSProperties}
    >
      <Header menu={menu} itemCount={itemCount} />

      {/* Gövde, başlığın üstüne hafifçe biner */}
      <div className="relative -mt-5 flex flex-1 flex-col rounded-t-[min(var(--m-r),28px)] bg-[var(--m-bg)]">
        <InfoCard menu={menu} />
        {banner}
        <div className="h-3" aria-hidden />
        <MenuBrowser categories={categories} layout={restaurant.menuLayout} preview={preview} />
      </div>

      <footer className="border-t border-[var(--m-line)] bg-[var(--m-foot)]">
        <div className="mx-auto flex max-w-2xl flex-col gap-3 px-5 py-8 text-sm text-[var(--m-mut)]">
          <p className="font-heading text-base font-bold text-[var(--m-fg)]">
            {restaurant.name} · {branch.name}
          </p>
          <p className="text-[13px]">Alerjen ve içerik bilgisi için personelimize danışabilirsiniz.</p>
          <p className="mt-3 flex items-center gap-1.5 font-mono text-[10px] tracking-[0.08em] uppercase opacity-70">
            <span className="grid size-4 place-items-center rounded-[4px] bg-[#7c74ee] font-heading text-[9px] font-bold text-white normal-case">
              M
            </span>
            Menüce · Menün cebinde
          </p>
        </div>
      </footer>
    </div>
  );
}

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toLocaleUpperCase("tr"))
    .join("");
}

function Header({ menu, itemCount }: { menu: PublicMenu; itemCount: number }) {
  const { restaurant, branch } = menu;
  const cover = restaurant.coverPath;
  return (
    <header
      className={cn(
        "relative overflow-hidden",
        cover ? "text-white" : "bg-[var(--brand)] text-[var(--brand-fg)]",
      )}
    >
      {cover ? (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`/api/uploads/${cover}`} alt="" className="absolute inset-0 size-full object-cover" fetchPriority="high" />
          <div aria-hidden className="absolute inset-0 bg-[linear-gradient(to_top,rgba(0,0,0,.72)_0%,rgba(0,0,0,.35)_55%,rgba(0,0,0,.12)_100%)]" />
        </>
      ) : (
        // Hafif ışık lekesi: düz renk bandına derinlik verir
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-60"
          style={{
            background: "radial-gradient(120% 90% at 100% 0%, color-mix(in srgb, var(--brand-fg) 18%, transparent) 0%, transparent 55%)",
          }}
        />
      )}
      <div className={cn("relative mx-auto flex max-w-2xl flex-col gap-3 px-5 pb-10", cover ? "min-h-[250px] justify-end pt-16" : "pt-8")}>
        <div className="flex items-center gap-4">
          {restaurant.logoPath ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={`/api/uploads/${restaurant.logoPath}`}
              alt=""
              width={72}
              height={72}
              className="size-[72px] shrink-0 rounded-[min(var(--m-r),18px)] bg-white object-contain p-1.5 shadow-[0_6px_20px_rgba(0,0,0,.18)]"
            />
          ) : (
            <span
              aria-hidden
              className={cn(
                "grid size-[72px] shrink-0 place-items-center rounded-[min(var(--m-r),18px)] font-heading text-2xl font-extrabold",
                cover ? "bg-white/15 backdrop-blur" : "bg-[color-mix(in_srgb,var(--brand-fg)_14%,transparent)]",
              )}
            >
              {initials(restaurant.name)}
            </span>
          )}
          <div className="min-w-0">
            <h1 className="font-heading text-[28px] leading-[1.1] font-extrabold tracking-[-0.03em] text-balance">{restaurant.name}</h1>
            <p className="mt-1.5 flex flex-wrap items-center gap-x-2 text-[14px] font-medium opacity-85">
              <span>{branch.name}</span>
              {itemCount > 0 && (
                <>
                  <span aria-hidden>·</span>
                  <span>{itemCount} ürün</span>
                </>
              )}
            </p>
          </div>
        </div>
        {restaurant.welcomeText && <p className="max-w-[46ch] text-[15px] leading-relaxed whitespace-pre-line opacity-90">{restaurant.welcomeText}</p>}
      </div>
    </header>
  );
}

/** Şube bilgileri: çalışma saati, telefon, Wi-Fi, adres, Instagram. Hiçbiri yoksa görünmez. */
function InfoCard({ menu }: { menu: PublicMenu }) {
  const { restaurant, branch } = menu;
  const rows = [
    branch.openingHours && { key: "h", icon: Clock, node: <span className="whitespace-pre-line">{branch.openingHours}</span> },
    branch.wifiName && { key: "w", icon: Wifi, node: <WifiRow name={branch.wifiName} password={branch.wifiPassword} /> },
    branch.phone && {
      key: "p",
      icon: Phone,
      node: (
        <a href={`tel:${branch.phone.replace(/[^\d+]/g, "")}`} className="font-medium underline-offset-2 hover:underline">
          {branch.phone}
        </a>
      ),
    },
    branch.address && {
      key: "a",
      icon: MapPin,
      node: (
        <a
          href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${restaurant.name} ${branch.address}`)}`}
          target="_blank"
          rel="noreferrer"
          className="underline-offset-2 hover:underline"
        >
          {branch.address}
        </a>
      ),
    },
    restaurant.instagram && {
      key: "i",
      icon: AtSign,
      node: (
        <a
          href={`https://instagram.com/${restaurant.instagram}`}
          target="_blank"
          rel="noreferrer"
          className="font-medium underline-offset-2 hover:underline"
        >
          @{restaurant.instagram}
        </a>
      ),
    },
  ].filter(Boolean) as { key: string; icon: typeof Clock; node: React.ReactNode }[];

  if (rows.length === 0) return null;
  return (
    <div className="mx-auto w-full max-w-2xl px-5 pt-5">
      <ul className="divide-y divide-[var(--m-line)] rounded-[var(--m-r)] border border-[var(--m-line)] bg-[var(--m-card)] px-4 text-[14px]">
        {rows.map((r) => (
          <li key={r.key} className="flex items-start gap-3 py-3">
            <r.icon className="mt-0.5 size-4 shrink-0 text-[var(--m-mut)]" aria-hidden />
            <div className="min-w-0 flex-1">{r.node}</div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function WifiRow({ name, password }: { name: string; password: string | null }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="min-w-0">
        <span className="block font-medium">{name}</span>
        {password && <span className="block font-mono text-[13px] break-all text-[var(--m-mut)]">Şifre: {password}</span>}
      </div>
      {password && (
        <button
          type="button"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(password);
              setCopied(true);
              setTimeout(() => setCopied(false), 2000);
            } catch {
              /* pano izni yoksa şifre zaten ekranda yazılı */
            }
          }}
          className="flex h-9 shrink-0 items-center gap-1.5 rounded-[var(--m-r-pill)] bg-[var(--m-soft)] px-3 text-[13px] font-semibold"
          aria-live="polite"
        >
          {copied ? <Check className="size-3.5" aria-hidden /> : <Copy className="size-3.5" aria-hidden />}
          {copied ? "Kopyalandı" : "Kopyala"}
        </button>
      )}
    </div>
  );
}
