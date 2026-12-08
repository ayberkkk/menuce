"use client";

import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { Search } from "lucide-react";
import { allergenName, ui, type DisplayLanguage } from "@/lib/menu-languages";
import { formatKurus } from "@/lib/money";
import { cn } from "@/lib/utils";
import type { PublicCategory, PublicMenuAppearance, PublicMenuItem } from "@/server/services/public/menu";
import { QuickAdd } from "./ordering";

/**
 * Misafirin gördüğü menü gövdesi.
 *
 * Tasarım ilkeleri:
 *  - Her şey listede: ürüne dokunup bir şey açmak gerekmez. Fotoğraf, ad, açıklamanın tamamı,
 *    alerjenler ve fiyat birlikte görünür; sepete ekleme fotoğrafın köşesindeki "+" ile yapılır.
 *  - Görsel odaklı ama sade: büyük kategori afişi yok; kategori fotoğrafı yalnızca üstteki
 *    çubukta küçük simge olarak durur. Başlıklar ince, ürünler arasında yalnızca çizgi.
 *  - Önce 375 px telefon: başparmakla erişilen yapışkan kategori çubuğu ve arama.
 *
 * Renkler ve köşeler tema değişkenlerinden gelir (bkz. ./theme.ts). Üç düzen:
 *  - LIST: metin solda, kare fotoğraf sağda
 *  - CARDS: üstte geniş fotoğraf, altta metin
 *  - GRID: iki sütun; kare fotoğraf, ad, fiyat ve kısa açıklama
 */
type Layout = PublicMenuAppearance["menuLayout"];

const norm = (s: string) => s.toLocaleLowerCase("tr").normalize("NFD").replace(/\p{M}/gu, "");
const img = (p: string) => `/api/uploads/${p}`;

export function MenuBrowser({
  categories,
  layout = "LIST",
  preview = false,
  lang = "tr",
}: {
  categories: PublicCategory[];
  layout?: Layout;
  /** Paneldeki önizleme: kaydırma takibi kapsayıcıya göre yapılır */
  preview?: boolean;
  /** Arayüz metinlerinin dili (ürün metinleri zaten çevrilmiş gelir) */
  lang?: DisplayLanguage;
}) {
  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const deferred = useDeferredValue(query);
  const q = norm(deferred.trim());

  const results = useMemo(() => {
    if (!q) return null;
    return categories
      .map((c) => ({
        ...c,
        items: c.items.filter(
          (i) => norm(i.name).includes(q) || (i.description && norm(i.description).includes(q)) || i.tags.some((t) => norm(t).includes(q)),
        ),
      }))
      .filter((c) => c.items.length > 0);
  }, [categories, q]);

  const shown = results ?? categories;
  const total = categories.reduce((s, c) => s + c.items.length, 0);

  return (
    <>
      <CategoryBar
        categories={categories}
        searching={searching}
        query={query}
        preview={preview}
        lang={lang}
        onQuery={setQuery}
        onSearch={(on) => {
          setSearching(on);
          if (!on) setQuery("");
        }}
      />

      <main className="mx-auto w-full max-w-2xl flex-1 pb-12">
        {total === 0 ? (
          <p className="px-5 py-20 text-center text-[var(--m-mut)]">{ui(lang, "preparing")}</p>
        ) : shown.length === 0 ? (
          <div className="px-5 py-16 text-center">
            <p className="font-heading text-lg font-bold">{ui(lang, "noResults")}</p>
            <p className="mt-1 text-sm text-[var(--m-mut)]">
              &quot;{query.trim()}&quot; {ui(lang, "noMatch")}
            </p>
          </div>
        ) : (
          shown.map((category, ci) => (
            <section
              key={category.id}
              id={results ? undefined : `k-${category.id}`}
              data-cat={category.id}
              className="scroll-mt-[72px] pt-8"
              aria-labelledby={`b-${category.id}`}
            >
              <div className="flex items-baseline justify-between gap-3 px-5 pb-1">
                <h2 id={`b-${category.id}`} className="font-heading text-[22px] font-bold tracking-[-0.02em]">
                  {category.name}
                </h2>
                <span className="text-[12px] text-[var(--m-mut)] tabular-nums">
                  {category.items.length} {ui(lang, "products")}
                </span>
              </div>
              {layout === "GRID" ? (
                <ul className="grid grid-cols-2 gap-x-3 gap-y-5 px-5 pt-3">
                  {category.items.map((item, ii) => (
                    <ItemTile key={item.id} item={item} eager={ci === 0 && ii < 4} lang={lang} />
                  ))}
                </ul>
              ) : layout === "CARDS" ? (
                <ul className="flex flex-col gap-6 px-5 pt-3">
                  {category.items.map((item, ii) => (
                    <ItemCard key={item.id} item={item} eager={ci === 0 && ii < 2} lang={lang} />
                  ))}
                </ul>
              ) : (
                <ul className="divide-y divide-[var(--m-line)]">
                  {category.items.map((item, ii) => (
                    <ItemRow key={item.id} item={item} eager={ci === 0 && ii < 4} lang={lang} />
                  ))}
                </ul>
              )}
            </section>
          ))
        )}
      </main>
    </>
  );
}

function Price({ item, className }: { item: PublicMenuItem; className?: string }) {
  return (
    <span className={cn("inline-flex items-baseline gap-1.5", className)}>
      <span className={cn("font-semibold tabular-nums", item.soldOut && "text-[var(--m-mut)] line-through")}>{formatKurus(item.priceKurus)}</span>
      {item.regularPriceKurus !== undefined && (
        // Saatli fırsat: eski fiyat üstü çizili
        <s className="text-[0.85em] font-normal text-[var(--m-mut)] tabular-nums">{formatKurus(item.regularPriceKurus)}</s>
      )}
    </span>
  );
}

function SoldOut({ lang }: { lang: DisplayLanguage }) {
  return (
    <span className="rounded-[var(--m-r-pill)] bg-[var(--m-fg)] px-2 py-0.5 text-[11px] font-semibold text-[var(--m-bg)]">{ui(lang, "soldOut")}</span>
  );
}

/** Fırsat etiketi ("Happy hour"): yalnızca fırsat şu an geçerliyken */
function CampaignBadge({ item }: { item: PublicMenuItem }) {
  if (!item.campaignLabel) return null;
  return (
    <span className="rounded-[var(--m-r-pill)] bg-[var(--brand)] px-2 py-0.5 text-[11px] font-semibold text-[var(--brand-fg)]">{item.campaignLabel}</span>
  );
}

/** Etiketler (vejetaryen, acılı …) ve alerjenler: ikisi de görünür, alerjen ayrı satırda. */
function Facts({ item, compact = false, lang }: { item: PublicMenuItem; compact?: boolean; lang: DisplayLanguage }) {
  const tags = compact ? item.tags.slice(0, 2) : item.tags;
  if (tags.length === 0 && item.allergens.length === 0) return null;
  return (
    <div className="flex flex-col gap-1.5">
      {tags.length > 0 && (
        <ul className="flex flex-wrap gap-1.5" aria-label="Etiketler">
          {tags.map((t) => (
            <li key={t} className="rounded-[var(--m-r-pill)] bg-[var(--accent-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--accent-ink)]">
              {t}
            </li>
          ))}
        </ul>
      )}
      {item.allergens.length > 0 && (
        <p className="text-[12px] leading-snug text-[var(--m-mut)]">
          <span className="font-semibold">{ui(lang, "allergen")}:</span> {item.allergens.map((a) => allergenName(lang, a)).join(", ")}
        </p>
      )}
    </div>
  );
}

/** Kare ürün fotoğrafı; masa QR'ında köşesinde "+" (sepete ekle) durur. */
function Photo({
  item,
  eager,
  className,
  sizes,
}: {
  item: PublicMenuItem;
  eager: boolean;
  className: string;
  sizes?: { width: number; height: number };
}) {
  return (
    <div className={cn("relative shrink-0", className)}>
      {item.imagePath ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={img(item.imagePath)}
          alt={item.name}
          {...sizes}
          loading={eager ? "eager" : "lazy"}
          decoding="async"
          className={cn("size-full rounded-[var(--m-r-img)] bg-[var(--m-soft)] object-cover", item.soldOut && "opacity-60 grayscale")}
        />
      ) : (
        <span
          aria-hidden
          className="grid size-full place-items-center rounded-[var(--m-r-img)] bg-[var(--accent-soft)] font-heading text-3xl font-extrabold text-[var(--accent-ink)]"
        >
          {item.name.slice(0, 1).toLocaleUpperCase("tr")}
        </span>
      )}
      <div className="absolute right-2 bottom-2">
        <QuickAdd item={item} />
      </div>
    </div>
  );
}

function ItemRow({ item, eager, lang }: { item: PublicMenuItem; eager: boolean; lang: DisplayLanguage }) {
  return (
    <li className="flex gap-4 px-5 py-5">
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <h3 className={cn("text-[17px] leading-snug font-semibold text-balance", item.soldOut && "text-[var(--m-mut)]")}>{item.name}</h3>
        {item.description && <p className="text-[14px] leading-relaxed text-[var(--m-mut)]">{item.description}</p>}
        <div className="flex flex-wrap items-center gap-2 pt-0.5">
          <Price item={item} className="text-[16px]" />
          <CampaignBadge item={item} />
          {item.soldOut && <SoldOut lang={lang} />}
        </div>
        <Facts item={item} lang={lang} />
      </div>
      <Photo item={item} eager={eager} className="size-[124px]" sizes={{ width: 124, height: 124 }} />
    </li>
  );
}

function ItemCard({ item, eager, lang }: { item: PublicMenuItem; eager: boolean; lang: DisplayLanguage }) {
  return (
    <li className="flex flex-col gap-3">
      <Photo item={item} eager={eager} className="aspect-[4/3] w-full" />
      <div className="flex flex-col gap-1.5">
        <div className="flex items-baseline justify-between gap-3">
          <h3 className={cn("text-[18px] leading-snug font-semibold text-balance", item.soldOut && "text-[var(--m-mut)]")}>{item.name}</h3>
          <Price item={item} className="shrink-0 text-[16px]" />
        </div>
        {(item.soldOut || item.campaignLabel) && (
          <div className="flex flex-wrap gap-1.5">
            <CampaignBadge item={item} />
            {item.soldOut && <SoldOut lang={lang} />}
          </div>
        )}
        {item.description && <p className="text-[14px] leading-relaxed text-[var(--m-mut)]">{item.description}</p>}
        <Facts item={item} lang={lang} />
      </div>
    </li>
  );
}

function ItemTile({ item, eager, lang }: { item: PublicMenuItem; eager: boolean; lang: DisplayLanguage }) {
  return (
    <li className="flex min-w-0 flex-col gap-2">
      <Photo item={item} eager={eager} className="aspect-square w-full" />
      <div className="flex min-w-0 flex-col gap-1">
        <h3 className={cn("text-[15px] leading-snug font-semibold", item.soldOut && "text-[var(--m-mut)]")}>{item.name}</h3>
        <div className="flex flex-wrap items-center gap-1.5">
          <Price item={item} className="text-[15px]" />
          <CampaignBadge item={item} />
          {item.soldOut && <SoldOut lang={lang} />}
        </div>
        {item.description && <p className="line-clamp-3 text-[13px] leading-snug text-[var(--m-mut)]">{item.description}</p>}
        <Facts item={item} compact lang={lang} />
      </div>
    </li>
  );
}

/** Yapışkan kategori çubuğu + arama. Kaydırdıkça etkin kategori vurgulanır. */
function CategoryBar({
  categories,
  searching,
  query,
  preview,
  lang,
  onQuery,
  onSearch,
}: {
  categories: PublicCategory[];
  searching: boolean;
  query: string;
  preview: boolean;
  lang: DisplayLanguage;
  onQuery: (q: string) => void;
  onSearch: (on: boolean) => void;
}) {
  const [active, setActive] = useState(categories[0]?.id);
  const barRef = useRef<HTMLDivElement>(null);
  const navRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const clickedAt = useRef(0);

  useEffect(() => {
    if (searching) return;
    // Önizlemede sayfa değil, telefon çerçevesinin kaydırma kabı izlenir
    const root = preview ? (barRef.current?.closest("[data-menu-scroll]") as HTMLElement | null) : null;
    const scope: ParentNode = root ?? document;
    const sections = categories
      .map((c) => scope.querySelector<HTMLElement>(`[data-cat="${c.id}"]`))
      .filter((el): el is HTMLElement => el !== null);
    // Okuma bandındaki bölümleri takip et; bant içinde sıralamada ilk olan etkin sayılır
    const visible = new Set<string>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          const id = (e.target as HTMLElement).dataset.cat!;
          if (e.isIntersecting) visible.add(id);
          else visible.delete(id);
        }
        // Dokunulan sekmeye yumuşak kaydırma sürerken vurgu zıplamasın
        if (Date.now() - clickedAt.current < 800) return;
        const first = categories.find((c) => visible.has(c.id));
        if (first) setActive(first.id);
      },
      { root, rootMargin: "-72px 0px -60% 0px" },
    );
    sections.forEach((s) => observer.observe(s));
    return () => observer.disconnect();
  }, [categories, searching, preview]);

  useEffect(() => {
    const nav = navRef.current;
    const button = nav?.querySelector<HTMLElement>(`[data-id="${active}"]`);
    if (nav && button) {
      // Kaydırma kabına göre konum (offsetLeft yapışkan kaba göre olduğu için kullanılmaz)
      const left = button.getBoundingClientRect().left - nav.getBoundingClientRect().left + nav.scrollLeft;
      nav.scrollTo({ left: left - nav.clientWidth / 2 + button.clientWidth / 2, behavior: "smooth" });
    }
  }, [active]);

  useEffect(() => {
    if (searching) inputRef.current?.focus();
  }, [searching]);

  if (categories.length === 0) return null;
  return (
    <div
      ref={barRef}
      className="sticky top-0 z-10 border-b border-[var(--m-line)] bg-[color-mix(in_srgb,var(--m-bg)_94%,transparent)] backdrop-blur"
    >
      <div className="mx-auto flex h-[60px] max-w-2xl items-center gap-2 px-3">
        {searching ? (
          <>
            <div className="flex h-11 flex-1 items-center gap-2 rounded-[var(--m-r-pill)] bg-[var(--m-soft)] px-4">
              <Search className="size-4 text-[var(--m-mut)]" aria-hidden />
              <input
                ref={inputRef}
                type="search"
                value={query}
                onChange={(e) => onQuery(e.target.value)}
                placeholder={ui(lang, "search")}
                aria-label={ui(lang, "search")}
                enterKeyHint="search"
                className="min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder:text-[var(--m-mut)]"
              />
            </div>
            <button type="button" onClick={() => onSearch(false)} className="h-11 shrink-0 rounded-full px-3 text-sm font-semibold">
              {ui(lang, "cancel")}
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={() => onSearch(true)}
              aria-label={ui(lang, "search")}
              className="grid size-11 shrink-0 place-items-center rounded-[var(--m-r-pill)] bg-[var(--m-soft)]"
            >
              <Search className="size-[18px]" />
            </button>
            <nav aria-label="Kategoriler" className="min-w-0 flex-1">
              <div
                ref={navRef}
                className="flex gap-1.5 overflow-x-auto py-2 pr-2 pl-0.5 [scrollbar-width:none] [mask-image:linear-gradient(to_right,transparent,#000_12px,#000_calc(100%-24px),transparent)]"
              >
                {categories.map((c) => (
                  <a
                    key={c.id}
                    href={`#k-${c.id}`}
                    data-id={c.id}
                    aria-current={active === c.id ? "true" : undefined}
                    onClick={(e) => {
                      clickedAt.current = Date.now();
                      setActive(c.id);
                      if (preview) {
                        // Önizlemede adres çubuğu değişmesin; yalnızca çerçeve kaysın
                        e.preventDefault();
                        barRef.current
                          ?.closest("[data-menu-scroll]")
                          ?.querySelector(`[data-cat="${c.id}"]`)
                          ?.scrollIntoView({ behavior: "smooth", block: "start" });
                      }
                    }}
                    className={cn(
                      "flex h-10 shrink-0 items-center gap-2 rounded-[var(--m-r-pill)] text-[14px] font-semibold whitespace-nowrap transition-colors",
                      c.imagePath ? "pr-4 pl-1.5" : "px-4",
                      active === c.id
                        ? "bg-[var(--brand)] text-[var(--brand-fg)]"
                        : "text-[color-mix(in_srgb,var(--m-fg)_75%,transparent)] hover:bg-[var(--m-soft)]",
                    )}
                  >
                    {c.imagePath && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={img(c.imagePath)} alt="" className="size-7 rounded-[var(--m-r-pill)] object-cover" />
                    )}
                    {c.name}
                  </a>
                ))}
              </div>
            </nav>
          </>
        )}
      </div>
    </div>
  );
}
