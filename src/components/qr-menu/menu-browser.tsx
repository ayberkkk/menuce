"use client";

import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { Search } from "lucide-react";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { formatKurus } from "@/lib/money";
import { cn } from "@/lib/utils";
import type { PublicCategory, PublicMenuAppearance, PublicMenuItem } from "@/server/services/public/menu";
import { AddToCart, InCartBadge } from "./ordering";

/**
 * Misafirin gördüğü menü gövdesi.
 *
 * Tasarım ilkeleri (mobil menü araştırmasından):
 *  - Önce 375 px telefon: tek sütun, başparmakla erişilen yapışkan kategori çubuğu.
 *  - Okunaklı hiyerarşi: kategori 20 px > ürün adı 17 px = fiyat > açıklama 14 px.
 *  - Arama: uzun menülerde kaydırmadan bulmak için.
 *  - Ayrıntı (büyük fotoğraf, alerjenler) ürüne dokununca alttan açılan panelde; liste sade kalır.
 *
 * Renkler ve köşeler tema değişkenlerinden gelir (bkz. ./theme.ts). Üç düzen:
 *  - LIST: metin solda, küçük fotoğraf sağda
 *  - CARDS: üstte geniş fotoğraf, altta metin
 *  - GRID: iki sütun; fotoğraf, ad ve fiyat
 */
type Layout = PublicMenuAppearance["menuLayout"];

const norm = (s: string) => s.toLocaleLowerCase("tr").normalize("NFD").replace(/\p{M}/gu, "");
const img = (p: string) => `/api/uploads/${p}`;

export function MenuBrowser({
  categories,
  layout = "LIST",
  preview = false,
}: {
  categories: PublicCategory[];
  layout?: Layout;
  /** Paneldeki önizleme: ürün paneli açılmaz, kaydırma takibi kapsayıcıya göre yapılır */
  preview?: boolean;
}) {
  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [selected, setSelected] = useState<PublicMenuItem | null>(null);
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
  const open = preview ? () => {} : setSelected;

  return (
    <>
      <CategoryBar
        categories={categories}
        searching={searching}
        query={query}
        preview={preview}
        onQuery={setQuery}
        onSearch={(on) => {
          setSearching(on);
          if (!on) setQuery("");
        }}
      />

      <main className="mx-auto w-full max-w-2xl flex-1 pb-12">
        {total === 0 ? (
          <p className="px-5 py-20 text-center text-[var(--m-mut)]">Menü hazırlanıyor. Lütfen daha sonra tekrar bakın.</p>
        ) : shown.length === 0 ? (
          <div className="px-5 py-16 text-center">
            <p className="font-heading text-lg font-bold">Sonuç yok</p>
            <p className="mt-1 text-sm text-[var(--m-mut)]">&quot;{query.trim()}&quot; ile eşleşen ürün bulunamadı.</p>
          </div>
        ) : (
          shown.map((category, ci) => (
            <section
              key={category.id}
              id={results ? undefined : `k-${category.id}`}
              data-cat={category.id}
              className="scroll-mt-[72px] pt-7"
              aria-labelledby={`b-${category.id}`}
            >
              {category.imagePath && !results && (
                <div className="px-5 pb-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={img(category.imagePath)}
                    alt=""
                    loading={ci < 2 ? "eager" : "lazy"}
                    decoding="async"
                    className="aspect-[5/2] w-full rounded-[var(--m-r)] bg-[var(--m-soft)] object-cover"
                  />
                </div>
              )}
              <div className="flex items-baseline justify-between gap-3 px-5 pb-1">
                <h2 id={`b-${category.id}`} className="font-heading text-xl font-bold tracking-[-0.02em]">
                  {category.name}
                </h2>
                <span className="font-mono text-[11px] text-[var(--m-mut)]">{category.items.length} ürün</span>
              </div>
              {layout === "GRID" ? (
                <ul className="grid grid-cols-2 gap-3 px-5 pt-3">
                  {category.items.map((item, ii) => (
                    <ItemTile key={item.id} item={item} eager={ci === 0 && ii < 4} onOpen={() => open(item)} />
                  ))}
                </ul>
              ) : layout === "CARDS" ? (
                <ul className="flex flex-col gap-3 px-5 pt-3">
                  {category.items.map((item, ii) => (
                    <ItemCard key={item.id} item={item} eager={ci === 0 && ii < 2} onOpen={() => open(item)} />
                  ))}
                </ul>
              ) : (
                <ul className="divide-y divide-[var(--m-line)]">
                  {category.items.map((item, ii) => (
                    <ItemRow key={item.id} item={item} eager={ci === 0 && ii < 4} onOpen={() => open(item)} />
                  ))}
                </ul>
              )}
            </section>
          ))
        )}
      </main>

      {!preview && <ItemSheet item={selected} onClose={() => setSelected(null)} />}
    </>
  );
}

function label(item: PublicMenuItem) {
  return `${item.name}, ${formatKurus(item.priceKurus)}${item.soldOut ? ", tükendi" : ""}. Ayrıntılar`;
}

function Price({ item, className }: { item: PublicMenuItem; className?: string }) {
  return (
    <span className={cn("font-semibold tabular-nums", item.soldOut && "line-through", className)}>{formatKurus(item.priceKurus)}</span>
  );
}

function SoldOut() {
  return (
    <span className="rounded-[var(--m-r-pill)] bg-[var(--m-fg)] px-2 py-0.5 text-[11px] font-semibold text-[var(--m-bg)]">Tükendi</span>
  );
}

function Tags({ tags, max = 3 }: { tags: string[]; max?: number }) {
  return tags.slice(0, max).map((t) => (
    <span key={t} className="rounded-[var(--m-r-pill)] bg-[var(--accent-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--accent-ink)]">
      {t}
    </span>
  ));
}

const pressable =
  "w-full text-left transition-colors active:bg-[var(--m-soft)] [@media(hover:hover)]:hover:bg-[color-mix(in_srgb,var(--m-soft)_55%,transparent)]";

function ItemRow({ item, eager, onOpen }: { item: PublicMenuItem; eager: boolean; onOpen: () => void }) {
  return (
    <li>
      <button type="button" onClick={onOpen} className={cn("flex gap-4 px-5 py-4", pressable)} aria-label={label(item)}>
        <div className={cn("flex min-w-0 flex-1 flex-col", item.soldOut && "opacity-55")}>
          <h3 className="text-[17px] leading-snug font-semibold text-balance">{item.name}</h3>
          {item.description && <p className="mt-1 line-clamp-2 text-[14px] leading-snug text-[var(--m-mut)]">{item.description}</p>}
          <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1.5">
            <Price item={item} className="text-[16px]" />
            {item.soldOut && <SoldOut />}
            <InCartBadge itemId={item.id} />
            <Tags tags={item.tags} />
          </div>
        </div>
        {item.imagePath && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={img(item.imagePath)}
            alt=""
            width={104}
            height={104}
            loading={eager ? "eager" : "lazy"}
            decoding="async"
            className={cn("size-[104px] shrink-0 rounded-[var(--m-r-img)] bg-[var(--m-soft)] object-cover", item.soldOut && "grayscale")}
          />
        )}
      </button>
    </li>
  );
}

function ItemCard({ item, eager, onOpen }: { item: PublicMenuItem; eager: boolean; onOpen: () => void }) {
  return (
    <li>
      <button
        type="button"
        onClick={onOpen}
        className={cn("overflow-hidden rounded-[var(--m-r)] border border-[var(--m-line)] bg-[var(--m-card)]", pressable)}
        aria-label={label(item)}
      >
        {item.imagePath && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={img(item.imagePath)}
            alt=""
            loading={eager ? "eager" : "lazy"}
            decoding="async"
            className={cn("aspect-[16/9] w-full bg-[var(--m-soft)] object-cover", item.soldOut && "grayscale")}
          />
        )}
        <div className={cn("flex flex-col gap-1 p-4", item.soldOut && "opacity-60")}>
          <div className="flex items-baseline justify-between gap-3">
            <h3 className="text-[17px] leading-snug font-semibold text-balance">{item.name}</h3>
            <Price item={item} className="shrink-0 text-[16px]" />
          </div>
          {item.description && <p className="line-clamp-3 text-[14px] leading-snug text-[var(--m-mut)]">{item.description}</p>}
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5 empty:hidden">
            {item.soldOut && <SoldOut />}
            <InCartBadge itemId={item.id} />
            <Tags tags={item.tags} />
          </div>
        </div>
      </button>
    </li>
  );
}

function ItemTile({ item, eager, onOpen }: { item: PublicMenuItem; eager: boolean; onOpen: () => void }) {
  return (
    <li className="min-w-0">
      <button
        type="button"
        onClick={onOpen}
        className={cn("flex h-full flex-col overflow-hidden rounded-[var(--m-r)] border border-[var(--m-line)] bg-[var(--m-card)]", pressable)}
        aria-label={label(item)}
      >
        {item.imagePath ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={img(item.imagePath)}
            alt=""
            loading={eager ? "eager" : "lazy"}
            decoding="async"
            className={cn("aspect-square w-full bg-[var(--m-soft)] object-cover", item.soldOut && "grayscale")}
          />
        ) : (
          <span
            aria-hidden
            className="grid aspect-square w-full place-items-center bg-[var(--accent-soft)] font-heading text-3xl font-extrabold text-[var(--accent-ink)]"
          >
            {item.name.slice(0, 1).toLocaleUpperCase("tr")}
          </span>
        )}
        <div className={cn("flex flex-1 flex-col gap-1 p-3", item.soldOut && "opacity-60")}>
          <h3 className="line-clamp-2 text-[15px] leading-snug font-semibold">{item.name}</h3>
          <div className="mt-auto flex flex-wrap items-center gap-1.5 pt-1">
            <Price item={item} className="text-[15px]" />
            {item.soldOut && <SoldOut />}
            <InCartBadge itemId={item.id} />
          </div>
        </div>
      </button>
    </li>
  );
}

function ItemSheet({ item, onClose }: { item: PublicMenuItem | null; onClose: () => void }) {
  // Kapanış animasyonu sırasında içerik kaybolmasın
  const [shown, setShown] = useState(item);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- son açılan ürünü tut
  useEffect(() => void (item && setShown(item)), [item]);
  const i = item ?? shown;
  return (
    <Sheet open={item !== null} onOpenChange={(o) => !o && onClose()}>
      <SheetContent
        side="bottom"
        className="mx-auto max-h-[90svh] w-full max-w-2xl gap-0 overflow-y-auto rounded-t-[var(--m-r)] border-0 bg-[var(--m-card)] p-0 text-[var(--m-fg)]"
      >
        {i && (
          <>
            {i.imagePath ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={img(i.imagePath)}
                alt={i.name}
                className={cn("aspect-[16/10] w-full bg-[var(--m-soft)] object-cover", i.soldOut && "grayscale")}
              />
            ) : (
              <div className="mx-auto mt-3 h-1.5 w-10 rounded-full bg-[var(--m-line)]" aria-hidden />
            )}
            <div className="flex flex-col gap-4 px-5 pt-5 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
              <div>
                <SheetTitle className="font-heading text-[22px] leading-tight font-bold tracking-[-0.02em] text-[var(--m-fg)]">{i.name}</SheetTitle>
                <div className="mt-2 flex items-center gap-2">
                  <span className={cn("text-lg font-semibold tabular-nums", i.soldOut && "text-[var(--m-mut)] line-through")}>
                    {formatKurus(i.priceKurus)}
                  </span>
                  {i.soldOut && (
                    <span className="rounded-[var(--m-r-pill)] bg-[var(--m-fg)] px-2.5 py-0.5 text-xs font-semibold text-[var(--m-bg)]">
                      Bugün tükendi
                    </span>
                  )}
                </div>
              </div>
              {i.description ? (
                <SheetDescription className="text-[15px] leading-relaxed text-[var(--m-mut)]">{i.description}</SheetDescription>
              ) : (
                <SheetDescription className="sr-only">{i.name} ayrıntıları</SheetDescription>
              )}
              {i.tags.length > 0 && (
                <ul className="flex flex-wrap gap-2" aria-label="Etiketler">
                  {i.tags.map((t) => (
                    <li key={t} className="rounded-[var(--m-r-pill)] bg-[var(--accent-soft)] px-3 py-1 text-xs font-semibold text-[var(--accent-ink)]">
                      {t}
                    </li>
                  ))}
                </ul>
              )}
              <div className="rounded-[var(--m-r-img)] bg-[var(--m-soft)] p-4">
                <p className="font-mono text-[10px] font-medium tracking-[0.1em] text-[var(--m-mut)] uppercase">Alerjen bilgisi</p>
                {i.allergens.length > 0 ? (
                  <ul className="mt-2 flex flex-wrap gap-1.5">
                    {i.allergens.map((a) => (
                      <li key={a} className="rounded-md border border-[var(--m-line)] bg-[var(--m-card)] px-2 py-1 text-[13px] font-medium">
                        {a}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-1.5 text-[13px] text-[var(--m-mut)]">Bu ürün için alerjen bilgisi girilmemiş.</p>
                )}
                <p className="mt-3 text-[12px] leading-snug text-[var(--m-mut)]">Alerjiniz varsa sipariş vermeden önce lütfen personelimize danışın.</p>
              </div>
              {/* Masa QR'ında: adet, not, sepete ekle. Ürün değişince bölüm sıfırlanır. */}
              <AddToCart key={i.id} item={i} onAdded={onClose} />
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}

/** Yapışkan kategori çubuğu + arama. Kaydırdıkça etkin kategori vurgulanır. */
function CategoryBar({
  categories,
  searching,
  query,
  preview,
  onQuery,
  onSearch,
}: {
  categories: PublicCategory[];
  searching: boolean;
  query: string;
  preview: boolean;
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
                placeholder="Menüde ara"
                aria-label="Menüde ara"
                enterKeyHint="search"
                className="min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder:text-[var(--m-mut)]"
              />
            </div>
            <button type="button" onClick={() => onSearch(false)} className="h-11 shrink-0 rounded-full px-3 text-sm font-semibold">
              Vazgeç
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={() => onSearch(true)}
              aria-label="Menüde ara"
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
