"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, Printer } from "lucide-react";
import { describeCampaignWindow } from "@/lib/campaign";
import { allergenName, isRtl, languageInfo, ui, type DisplayLanguage, type MenuLanguage, type Translations } from "@/lib/menu-languages";
import { formatKurus } from "@/lib/money";
import { cn } from "@/lib/utils";

export interface PrintCategory {
  id: string;
  name: string;
  translations: Translations;
  items: {
    id: string;
    name: string;
    description: string | null;
    priceKurus: number;
    allergens: string[];
    tags: string[];
    translations: Translations;
    campaignLabel: string | null;
    campaignPriceKurus: number | null;
    campaignDays: number[];
    campaignStart: number | null;
    campaignEnd: number | null;
  }[];
}

type Paper = "A4" | "A3";

/**
 * Basılı menü. Tarayıcının yazdırma penceresi açılır; "PDF olarak kaydet" seçilerek PDF alınır.
 * Ayarlar (kâğıt, sütun, dil, açıklama/alerjen) yalnızca ekranda görünür, çıktıya girmez.
 */
export function PrintMenu({
  menuId,
  restaurant,
  languages,
  categories,
}: {
  menuId: string;
  restaurant: { name: string; logoPath: string | null; primaryColor: string };
  languages: MenuLanguage[];
  categories: PrintCategory[];
}) {
  const [paper, setPaper] = useState<Paper>("A4");
  const [columns, setColumns] = useState<1 | 2>(2);
  const [lang, setLang] = useState<DisplayLanguage>("tr");
  const [showDescriptions, setShowDescriptions] = useState(true);
  const [showAllergens, setShowAllergens] = useState(true);
  const [showCampaigns, setShowCampaigns] = useState(true);

  const text = (t: Translations, fallback: { name: string; description?: string | null }) => {
    const tr = lang === "tr" ? undefined : t[lang];
    return { name: tr?.name ?? fallback.name, description: tr?.description ?? fallback.description ?? null };
  };

  return (
    <div className="min-h-svh bg-[#eef0f3] print:bg-white">
      {/* Sayfa boyutu: seçime göre */}
      <style>{`@page { size: ${paper} portrait; margin: 14mm; } @media print { html, body { background: #fff; } }`}</style>

      <div className="sticky top-0 z-10 border-b bg-card/95 backdrop-blur print:hidden">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-5 gap-y-3 px-4 py-3 text-sm">
          <Link href={`/panel/menuler/${menuId}`} className="inline-flex items-center gap-1.5 font-medium text-muted-foreground hover:text-foreground">
            <ArrowLeft className="size-4" aria-hidden />
            Menüye dön
          </Link>
          <Choice label="Kâğıt" value={paper} options={[["A4", "A4"], ["A3", "A3"]]} onChange={(v) => setPaper(v as Paper)} />
          <Choice label="Sütun" value={String(columns)} options={[["1", "Tek"], ["2", "İki"]]} onChange={(v) => setColumns(Number(v) as 1 | 2)} />
          {languages.length > 0 && (
            <Choice
              label="Dil"
              value={lang}
              options={[["tr", "Türkçe"], ...languages.map((l) => [l, languageInfo(l)?.label ?? l] as [string, string])]}
              onChange={(v) => setLang(v as DisplayLanguage)}
            />
          )}
          <Toggle label="Açıklamalar" checked={showDescriptions} onChange={setShowDescriptions} />
          <Toggle label="Alerjenler" checked={showAllergens} onChange={setShowAllergens} />
          <Toggle label="Saatli fırsatlar" checked={showCampaigns} onChange={setShowCampaigns} />
          <button
            type="button"
            onClick={() => window.print()}
            className="ml-auto inline-flex h-10 items-center gap-2 rounded-lg bg-foreground px-4 font-semibold text-white hover:bg-black"
          >
            <Printer className="size-4" aria-hidden />
            Yazdır / PDF kaydet
          </button>
        </div>
        <p className="mx-auto max-w-5xl px-4 pb-2 text-xs text-muted-foreground">
          PDF için yazdırma penceresinde hedef olarak &quot;PDF olarak kaydet&quot;i seçin. Arka plan grafikleri seçeneğini açarsanız renkli başlıklar da basılır.
        </p>
      </div>

      <article
        lang={lang}
        dir={isRtl(lang) ? "rtl" : "ltr"}
        className={cn(
          "mx-auto my-6 bg-white px-[14mm] py-[12mm] text-[#16181d] shadow-[0_2px_16px_rgba(20,22,27,.08)] print:my-0 print:w-auto print:p-0 print:shadow-none",
          paper === "A4" ? "w-[210mm]" : "w-[297mm]",
        )}
        style={{ ["--brand" as string]: restaurant.primaryColor }}
      >
        <header className="mb-8 flex flex-col items-center gap-3 border-b-2 border-[var(--brand)] pb-6 text-center">
          {restaurant.logoPath && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={`/api/uploads/${restaurant.logoPath}`} alt="" className="h-20 w-auto object-contain" />
          )}
          <h1 className="font-heading text-[30pt] leading-none font-extrabold tracking-[-0.02em]">{restaurant.name}</h1>
        </header>

        <div className={cn(columns === 2 && "columns-2 gap-[12mm]")}>
          {categories.map((c) => (
            <section key={c.id} className="mb-7 break-inside-avoid-column">
              <h2 className="mb-3 border-b border-[#d9dce1] pb-1.5 font-heading text-[15pt] font-bold tracking-[0.02em] text-[var(--brand)] uppercase">
                {text(c.translations, c).name}
              </h2>
              <ul className="flex flex-col gap-3">
                {c.items.map((i) => {
                  const t = text(i.translations, i);
                  const slot = i.campaignStart !== null && i.campaignEnd !== null ? describeCampaignWindow(i) : "";
                  return (
                    <li key={i.id} className="break-inside-avoid">
                      <div className="flex items-baseline gap-2">
                        <span className="text-[11pt] font-semibold">{t.name}</span>
                        <span aria-hidden className="min-w-4 flex-1 translate-y-[-3px] border-b border-dotted border-[#9aa0a8]" />
                        <span className="text-[11pt] font-semibold tabular-nums">{formatKurus(i.priceKurus)}</span>
                      </div>
                      {showDescriptions && t.description && <p className="mt-0.5 text-[9pt] leading-snug text-[#555b65]">{t.description}</p>}
                      {showAllergens && i.allergens.length > 0 && (
                        <p className="mt-0.5 text-[8pt] text-[#6f7782]">
                          {ui(lang, "allergen")}: {i.allergens.map((a) => allergenName(lang, a)).join(", ")}
                        </p>
                      )}
                      {showCampaigns && slot && i.campaignPriceKurus !== null && (
                        <p className="mt-0.5 text-[8.5pt] font-semibold text-[var(--brand)]">
                          {i.campaignLabel ? `${i.campaignLabel} · ` : ""}
                          {slot} · {formatKurus(i.campaignPriceKurus)}
                        </p>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>

        {categories.length === 0 && <p className="py-20 text-center text-[#6f7782]">Bu menüde basılacak görünür ürün yok.</p>}

        <footer className="mt-6 border-t border-[#d9dce1] pt-3 text-center text-[8pt] text-[#6f7782]">{ui(lang, "allergenNote")}</footer>
      </article>
    </div>
  );
}

function Choice({ label, value, options, onChange }: { label: string; value: string; options: [string, string][]; onChange: (v: string) => void }) {
  return (
    <div className="flex items-center gap-2">
      <span className="text-muted-foreground">{label}</span>
      <div className="flex gap-0.5 rounded-lg bg-[#eef0f3] p-0.5" role="group" aria-label={label}>
        {options.map(([v, l]) => (
          <button
            key={v}
            type="button"
            aria-pressed={value === v}
            onClick={() => onChange(v)}
            className={cn("rounded-md px-2.5 py-1 font-medium", value === v ? "bg-card shadow-[0_1px_2px_rgba(20,22,27,.08)]" : "text-[#6f7782] hover:text-foreground")}
          >
            {l}
          </button>
        ))}
      </div>
    </div>
  );
}

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex items-center gap-1.5">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="size-4 accent-foreground" />
      {label}
    </label>
  );
}
