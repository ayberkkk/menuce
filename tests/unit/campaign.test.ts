import { describe, expect, it } from "vitest";
import {
  describeCampaignWindow,
  effectivePriceKurus,
  hhmmToMinutes,
  isCampaignActive,
  isOutsideCampaignWindow,
  istanbulClock,
  type CampaignFields,
} from "@/lib/campaign";

const base: CampaignFields = {
  priceKurus: 20000,
  campaignLabel: "Happy hour",
  campaignPriceKurus: 15000,
  campaignDays: [],
  campaignStart: 17 * 60,
  campaignEnd: 19 * 60,
  campaignOnly: false,
};

// Türkiye UTC+3 (yaz saati yok): 2026-12-07 Pazartesi
const at = (isoLocal: string) => new Date(`${isoLocal}+03:00`);

describe("saatli fırsat", () => {
  it("Türkiye saatini sunucu saat diliminden bağımsız okur", () => {
    expect(istanbulClock(new Date("2026-12-07T14:30:00Z"))).toEqual({ day: 1, minute: 17 * 60 + 30 });
  });

  it("aralık içinde fırsat fiyatı, dışında normal fiyat", () => {
    expect(effectivePriceKurus(base, at("2026-12-07T17:00:00"))).toBe(15000);
    expect(effectivePriceKurus(base, at("2026-12-07T18:59:00"))).toBe(15000);
    expect(effectivePriceKurus(base, at("2026-12-07T19:00:00"))).toBe(20000);
    expect(effectivePriceKurus(base, at("2026-12-07T16:59:00"))).toBe(20000);
  });

  it("gün kısıtı uygulanır", () => {
    const weekdays = { ...base, campaignDays: [1, 2, 3, 4, 5] };
    expect(isCampaignActive(weekdays, at("2026-12-11T18:00:00"))).toBe(true); // Cuma
    expect(isCampaignActive(weekdays, at("2026-12-12T18:00:00"))).toBe(false); // Cumartesi
  });

  it("gece yarısını aşan aralık önceki günün fırsatı sayılır", () => {
    const night = { ...base, campaignDays: [5], campaignStart: 22 * 60, campaignEnd: 2 * 60 }; // Cuma gecesi
    expect(isCampaignActive(night, at("2026-12-11T23:00:00"))).toBe(true); // Cuma 23:00
    expect(isCampaignActive(night, at("2026-12-12T01:30:00"))).toBe(true); // Cumartesi 01:30
    expect(isCampaignActive(night, at("2026-12-12T23:00:00"))).toBe(false); // Cumartesi 23:00
  });

  it("fiyatsız fırsat fiyatı değiştirmez; campaignOnly ürün aralık dışında yok sayılır", () => {
    const onlyWindow = { ...base, campaignPriceKurus: null, campaignOnly: true };
    expect(effectivePriceKurus(onlyWindow, at("2026-12-07T18:00:00"))).toBe(20000);
    expect(isOutsideCampaignWindow(onlyWindow, at("2026-12-07T18:00:00"))).toBe(false);
    expect(isOutsideCampaignWindow(onlyWindow, at("2026-12-07T20:00:00"))).toBe(true);
    expect(isOutsideCampaignWindow({ ...base, campaignOnly: false }, at("2026-12-07T20:00:00"))).toBe(false);
  });

  it("saat girişi ve kısa açıklama", () => {
    expect(hhmmToMinutes("17:30")).toBe(1050);
    expect(hhmmToMinutes("24:00")).toBe(1440);
    expect(hhmmToMinutes("25:00")).toBeNull();
    expect(hhmmToMinutes("abc")).toBeNull();
    expect(describeCampaignWindow({ ...base, campaignDays: [1, 2, 3, 4, 5] })).toBe("Pzt–Cum 17:00–19:00");
    expect(describeCampaignWindow({ ...base, campaignDays: [6, 7] })).toBe("Cmt, Paz 17:00–19:00");
    expect(describeCampaignWindow(base)).toBe("17:00–19:00");
  });
});
