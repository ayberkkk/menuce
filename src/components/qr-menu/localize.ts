"use client";

import { useEffect, useState } from "react";
import { effectivePriceKurus, isCampaignActive, isOutsideCampaignWindow } from "@/lib/campaign";
import { isMenuLanguage, pickLanguage, type DisplayLanguage, type MenuLanguage } from "@/lib/menu-languages";
import type { PublicCategory } from "@/server/services/public/menu";

const STORAGE_KEY = "menuce:dil";

/**
 * Misafirin dili: önce daha önce seçtiği dil, yoksa telefonun dili (menüde varsa), yoksa Türkçe.
 * Sunucu her zaman Türkçe çizer; seçim sayfa açıldıktan sonra uygulanır (önbellekli sayfa tek kalır).
 */
export function useMenuLanguage(available: readonly MenuLanguage[], enabled: boolean) {
  const [lang, setLangState] = useState<DisplayLanguage>("tr");
  const key = available.join(",");

  useEffect(() => {
    if (!enabled || available.length === 0) return;
    let stored: string | null = null;
    try {
      stored = localStorage.getItem(STORAGE_KEY);
    } catch {
      // gizli sekme vb.
    }
    const next =
      stored === "tr" ? "tr" : stored && isMenuLanguage(stored) && available.includes(stored) ? stored : pickLanguage(available, navigator.languages ?? [navigator.language]);
    // Tarayıcı bilgisi yalnızca istemcide okunabilir; ilk çizimden sonra bir kez uygulanır
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLangState(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, enabled]);

  function setLang(next: DisplayLanguage) {
    setLangState(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // önemli değil
    }
  }
  return [lang, setLang] as const;
}

/** Dakikada bir yenilenen saat: fırsat saatine girince/çıkınca menü kendiliğinden güncellenir. */
export function useMinuteClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(id);
  }, []);
  return now;
}

/**
 * Menüyü misafire gösterilecek hale getirir: seçili dildeki metinler, şu anki satış fiyatı
 * (saatli fırsat), yalnızca fırsat saatinde satılan ürünlerin süzülmesi.
 * Sepete giren fiyat da buradaki fiyattır; sunucu siparişi alırken fiyatı yeniden hesaplar.
 */
export function localizeCategories(categories: PublicCategory[], lang: DisplayLanguage, now: Date): PublicCategory[] {
  return categories
    .map((c) => {
      const ct = lang === "tr" ? undefined : c.translations[lang];
      return {
        ...c,
        name: ct?.name ?? c.name,
        items: c.items
          .filter((i) => !isOutsideCampaignWindow(i, now))
          .map((i) => {
            const t = lang === "tr" ? undefined : i.translations[lang];
            const price = effectivePriceKurus(i, now);
            return {
              ...i,
              name: t?.name ?? i.name,
              description: t?.description ?? i.description,
              priceKurus: price,
              regularPriceKurus: price !== i.priceKurus ? i.priceKurus : undefined,
              // Etiket yalnızca fırsat şu an geçerliyken gösterilir
              campaignLabel: isCampaignActive(i, now) ? i.campaignLabel : null,
            };
          }),
      };
    })
    .filter((c) => c.items.length > 0);
}
