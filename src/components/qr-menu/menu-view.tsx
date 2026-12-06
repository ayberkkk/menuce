"use client";

import { useState, type CSSProperties } from "react";
import { AtSign, Clock, MapPin, Phone, Wifi } from "lucide-react";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import type { PublicMenu } from "@/server/services/public/menu";
import { hasInfo, InfoTiles } from "./info-tiles";
import { MenuBrowser } from "./menu-browser";
import { menuVars } from "./theme";
import { MenuceMark } from "@/components/site/brand";

/**
 * QR menünün tamamı: kapak/başlık, menü gövdesi, şube bilgileri ve alt bilgi.
 * Herkese açık sayfa ve paneldeki canlı önizleme aynı bileşeni kullanır.
 *
 * Misafirin asıl işi menüye bakmak: ilk ekranda başlıktan hemen sonra menü başlar.
 * Şube bilgileri (Wi-Fi, saat, telefon, konum, Instagram) başlıkta tek satır kısayol olarak durur;
 * tam bilgi kartı sayfanın sonundadır.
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
      <Header menu={menu} itemCount={itemCount} preview={preview} />

      {/* Gövde, başlığın üstüne hafifçe biner */}
      <div className="relative -mt-5 flex flex-1 flex-col rounded-t-[min(var(--m-r),28px)] bg-[var(--m-bg)]">
        {banner}
        <div className="h-2" aria-hidden />
        <MenuBrowser categories={categories} layout={restaurant.menuLayout} preview={preview} />
        <InfoCard menu={menu} />
      </div>

      <footer className="border-t border-[var(--m-line)] bg-[var(--m-foot)]">
        <div className="mx-auto flex max-w-2xl flex-col gap-3 px-5 py-8 text-sm text-[var(--m-mut)]">
          <p className="font-heading text-base font-bold text-[var(--m-fg)]">
            {restaurant.name} · {branch.name}
          </p>
          <p className="text-[13px]">Alerjen ve içerik bilgisi için personelimize danışabilirsiniz.</p>
          <p className="mt-3 flex items-center gap-1.5 font-mono text-[10px] tracking-[0.08em] uppercase opacity-70">
            <MenuceMark size={16} />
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

function Header({ menu, itemCount, preview }: { menu: PublicMenu; itemCount: number; preview: boolean }) {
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
        <QuickInfo menu={menu} preview={preview} onCover={!!cover} />
      </div>
    </header>
  );
}

const mapsUrl = (menu: PublicMenu) =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${menu.restaurant.name} ${menu.branch.address ?? ""}`)}`;

/**
 * Başlıktaki kısayollar: Wi-Fi ve saat alttan açılan panelde gösterilir, telefon/konum/Instagram
 * doğrudan açılır. Panel önizlemesinde (portal yok) sayfadaki bilgi kartına kaydırır.
 */
function QuickInfo({ menu, preview, onCover }: { menu: PublicMenu; preview: boolean; onCover: boolean }) {
  const { restaurant, branch } = menu;
  const [sheet, setSheet] = useState(false);
  const chip = cn(
    "flex h-9 shrink-0 items-center gap-1.5 rounded-[var(--m-r-pill)] px-3 text-[13px] font-semibold backdrop-blur transition-opacity active:opacity-70",
    onCover ? "bg-white/18 text-white" : "bg-[color-mix(in_srgb,var(--brand-fg)_16%,transparent)]",
  );
  const openInfo = () => {
    if (preview) {
      const target = document.getElementById("bilgi");
      const scroller = target?.closest("[data-menu-scroll]");
      if (target && scroller) scroller.scrollTo({ top: target.offsetTop - 12, behavior: "smooth" });
      return;
    }
    setSheet(true);
  };
  const firstHours = branch.openingHours?.split("\n")[0]?.trim();
  const items = [
    branch.wifiName && (
      <button key="w" type="button" className={chip} onClick={openInfo}>
        <Wifi className="size-4" aria-hidden />
        Wi-Fi
      </button>
    ),
    firstHours && (
      <button key="h" type="button" className={chip} onClick={openInfo} aria-label={`Çalışma saatleri: ${branch.openingHours}`}>
        <Clock className="size-4" aria-hidden />
        <span className="max-w-[16ch] truncate">{firstHours}</span>
      </button>
    ),
    branch.phone && (
      <a key="p" className={chip} href={`tel:${branch.phone.replace(/[^\d+]/g, "")}`} aria-label={`Ara: ${branch.phone}`}>
        <Phone className="size-4" aria-hidden />
        Ara
      </a>
    ),
    branch.address && (
      <a key="a" className={chip} href={mapsUrl(menu)} target="_blank" rel="noreferrer" aria-label={`Yol tarifi: ${branch.address}`}>
        <MapPin className="size-4" aria-hidden />
        Konum
      </a>
    ),
    restaurant.instagram && (
      <a
        key="i"
        className={chip}
        href={`https://instagram.com/${restaurant.instagram}`}
        target="_blank"
        rel="noreferrer"
        aria-label={`Instagram: @${restaurant.instagram}`}
      >
        <AtSign className="size-4" aria-hidden />
        Instagram
      </a>
    ),
  ].filter(Boolean);
  if (items.length === 0) return null;

  return (
    <>
      {/* Sığmazsa yana kayar; kenara kadar uzanır */}
      <div className="-mx-5 flex gap-2 overflow-x-auto px-5 pt-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">{items}</div>
      {!preview && (
        <Sheet open={sheet} onOpenChange={setSheet}>
          <SheetContent
            side="bottom"
            className="mx-auto max-h-[85svh] w-full max-w-2xl gap-0 overflow-y-auto rounded-t-[var(--m-r)] border-0 bg-[var(--m-bg)] p-0 text-[var(--m-fg)]"
          >
            <div className="mx-auto mt-3 h-1.5 w-10 rounded-full bg-[var(--m-line)]" aria-hidden />
            <div className="flex flex-col gap-3 px-5 pt-4 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
              <SheetTitle className="font-heading text-[20px] font-bold tracking-[-0.02em] text-[var(--m-fg)]">
                {restaurant.name} · {branch.name}
              </SheetTitle>
              <SheetDescription className="sr-only">Şube bilgileri</SheetDescription>
              <InfoTiles menu={menu} />
            </div>
          </SheetContent>
        </Sheet>
      )}
    </>
  );
}

/** Şube bilgileri sayfanın sonunda, kutucuklar halinde. Hiçbiri yoksa görünmez. */
function InfoCard({ menu }: { menu: PublicMenu }) {
  if (!hasInfo(menu)) return null;
  return (
    <section id="bilgi" aria-labelledby="bilgi-baslik" className="mx-auto w-full max-w-2xl px-5 pt-4 pb-10">
      <h2 id="bilgi-baslik" className="pb-3 font-heading text-xl font-bold tracking-[-0.02em]">
        Ziyaret bilgileri
      </h2>
      <InfoTiles menu={menu} />
    </section>
  );
}
