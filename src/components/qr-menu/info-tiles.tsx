"use client";

import { useEffect, useMemo, useState } from "react";
import { AtSign, Check, Clock, Copy, MapPin, Navigation, Phone, Wifi } from "lucide-react";
import { istanbulNow, openStatus, parseHours, type OpenStatus } from "@/lib/hours";
import { cn } from "@/lib/utils";
import type { PublicMenu } from "@/server/services/public/menu";

/**
 * Şube bilgileri kutucuklar halinde: saat (şu an açık mı), Wi-Fi (dokun → şifre kopyalanır),
 * konum (yol tarifi), arama ve Instagram. Boş bırakılan bilgi kutucuk olarak görünmez.
 * Sayfanın sonunda ve başlıktaki kısayolların açtığı panelde aynı bileşen kullanılır.
 */
export function InfoTiles({ menu }: { menu: PublicMenu }) {
  const { restaurant, branch } = menu;
  const hasHours = !!branch.openingHours?.trim();
  const hasWifi = !!branch.wifiName;
  const tile = "rounded-[var(--m-r)] border border-[var(--m-line)] bg-[var(--m-card)]";

  return (
    <div className="grid grid-cols-2 gap-3">
      {hasHours && <HoursTile text={branch.openingHours!} className={cn(tile, !hasWifi && "col-span-2")} />}
      {hasWifi && <WifiTile name={branch.wifiName!} password={branch.wifiPassword} className={cn(tile, !hasHours && "col-span-2")} />}
      {branch.address && <LocationTile menu={menu} className={cn(tile, "col-span-2")} />}
      {branch.phone && (
        <a
          href={`tel:${branch.phone.replace(/[^\d+]/g, "")}`}
          className={cn(tile, "flex items-center gap-3 p-4 active:opacity-70", !restaurant.instagram && "col-span-2")}
        >
          <TileIcon>
            <Phone className="size-[18px]" aria-hidden />
          </TileIcon>
          <span className="min-w-0">
            <span className="block text-[15px] font-semibold">Ara</span>
            <span className="block truncate text-[12px] text-[var(--m-mut)] tabular-nums">{branch.phone}</span>
          </span>
        </a>
      )}
      {restaurant.instagram && (
        <a
          href={`https://instagram.com/${restaurant.instagram}`}
          target="_blank"
          rel="noreferrer"
          className={cn(tile, "flex items-center gap-3 p-4 active:opacity-70", !branch.phone && "col-span-2")}
        >
          <TileIcon>
            <AtSign className="size-[18px]" aria-hidden />
          </TileIcon>
          <span className="min-w-0">
            <span className="block text-[15px] font-semibold">Instagram</span>
            <span className="block truncate text-[12px] text-[var(--m-mut)]">@{restaurant.instagram}</span>
          </span>
        </a>
      )}
    </div>
  );
}

export function hasInfo(menu: PublicMenu) {
  const { restaurant, branch } = menu;
  return !!(branch.openingHours?.trim() || branch.wifiName || branch.address || branch.phone || restaurant.instagram);
}

function TileIcon({ children }: { children: React.ReactNode }) {
  return (
    <span className="grid size-10 shrink-0 place-items-center rounded-[var(--m-r-img)] bg-[var(--accent-soft)] text-[var(--accent-ink)]">
      {children}
    </span>
  );
}

function HoursTile({ text, className }: { text: string; className: string }) {
  const rules = useMemo(() => parseHours(text), [text]);
  // Saat istemcide hesaplanır (sunucu saati / önbellek farklı olabilir); her dakika güncellenir
  const [status, setStatus] = useState<OpenStatus | null>(null);
  useEffect(() => {
    if (!rules) return;
    const tick = () => setStatus(openStatus(rules, istanbulNow()));
    tick();
    const id = setInterval(tick, 60_000);
    return () => clearInterval(id);
  }, [rules]);

  return (
    <div className={cn(className, "flex flex-col gap-2 p-4")}>
      <div className="flex items-center gap-2">
        {status ? (
          <span
            aria-hidden
            className={cn(
              "size-2.5 shrink-0 rounded-full",
              status.open ? "bg-[#2fb36f] shadow-[0_0_0_4px_rgba(47,179,111,.18)]" : "bg-[#d9534f] shadow-[0_0_0_4px_rgba(217,83,79,.16)]",
            )}
          />
        ) : (
          <Clock className="size-4 text-[var(--m-mut)]" aria-hidden />
        )}
        <span className="text-[15px] font-semibold">{status ? status.title : "Çalışma saatleri"}</span>
      </div>
      {status?.detail && <p className="text-[13px] font-medium">{status.detail}</p>}
      <p className="text-[12px] leading-relaxed whitespace-pre-line text-[var(--m-mut)]">{text}</p>
    </div>
  );
}

function WifiTile({ name, password, className }: { name: string; password: string | null; className: string }) {
  const [copied, setCopied] = useState(false);
  const body = (
    <>
      <div className="flex items-center justify-between gap-2">
        <TileIcon>
          <Wifi className="size-[18px]" aria-hidden />
        </TileIcon>
        {password && (
          <span
            className={cn(
              "flex items-center gap-1 rounded-[var(--m-r-pill)] px-2.5 py-1 text-[11px] font-semibold",
              copied ? "bg-[#2fb36f] text-white" : "bg-[var(--m-soft)]",
            )}
            aria-live="polite"
          >
            {copied ? <Check className="size-3" aria-hidden /> : <Copy className="size-3" aria-hidden />}
            {copied ? "Kopyalandı" : "Kopyala"}
          </span>
        )}
      </div>
      <div className="mt-auto min-w-0 text-left">
        <span className="block text-[12px] text-[var(--m-mut)]">Wi-Fi</span>
        <span className="block truncate text-[15px] font-semibold">{name}</span>
        {password && <span className="block font-mono text-[12px] break-all text-[var(--m-mut)]">{password}</span>}
      </div>
    </>
  );
  if (!password) return <div className={cn(className, "flex flex-col gap-3 p-4")}>{body}</div>;
  return (
    <button
      type="button"
      aria-label={`Wi-Fi ${name}, şifreyi kopyala`}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(password);
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        } catch {
          /* pano izni yoksa şifre zaten yazılı */
        }
      }}
      className={cn(className, "flex flex-col gap-3 p-4 active:opacity-80")}
    >
      {body}
    </button>
  );
}

/** Konum: gerçek harita yüklenmez (üçüncü tarafa istek yok); dekoratif sokak deseni üstünde iğne. */
function LocationTile({ menu, className }: { menu: PublicMenu; className: string }) {
  const { restaurant, branch } = menu;
  const href = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${restaurant.name} ${branch.address}`)}`;
  return (
    <a href={href} target="_blank" rel="noreferrer" className={cn(className, "group overflow-hidden active:opacity-80")}>
      <div
        aria-hidden
        className="relative h-24 bg-[var(--m-soft)]"
        style={{
          backgroundImage: [
            "linear-gradient(115deg, transparent 46%, color-mix(in srgb, var(--m-fg) 9%, transparent) 46%, color-mix(in srgb, var(--m-fg) 9%, transparent) 54%, transparent 54%)",
            "linear-gradient(15deg, transparent 47%, color-mix(in srgb, var(--m-fg) 7%, transparent) 47%, color-mix(in srgb, var(--m-fg) 7%, transparent) 52%, transparent 52%)",
            "linear-gradient(color-mix(in srgb, var(--m-fg) 5%, transparent) 1px, transparent 1px)",
            "linear-gradient(90deg, color-mix(in srgb, var(--m-fg) 5%, transparent) 1px, transparent 1px)",
          ].join(","),
          backgroundSize: "100% 100%, 100% 100%, 22px 22px, 22px 22px",
        }}
      >
        <span className="absolute top-1/2 left-1/2 grid size-10 -translate-x-1/2 -translate-y-[70%] place-items-center rounded-full bg-[var(--brand)] text-[var(--brand-fg)] shadow-[0_6px_16px_rgba(0,0,0,.28)]">
          <MapPin className="size-5" />
        </span>
      </div>
      <div className="flex items-center justify-between gap-3 p-4">
        <span className="min-w-0">
          <span className="block text-[12px] text-[var(--m-mut)]">Adres</span>
          <span className="block text-[15px] font-semibold text-balance">{branch.address}</span>
        </span>
        <span className="flex shrink-0 items-center gap-1.5 rounded-[var(--m-r-pill)] bg-[var(--brand)] px-3.5 py-2 text-[13px] font-semibold text-[var(--brand-fg)]">
          <Navigation className="size-3.5" aria-hidden />
          Yol tarifi
        </span>
      </div>
    </a>
  );
}
