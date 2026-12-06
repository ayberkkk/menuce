import { describe, expect, it } from "vitest";
import { istanbulNow, openStatus, parseHours } from "@/lib/hours";

// 0 = Pazar … 6 = Cumartesi
const at = (day: number, hm: string) => ({ day: day as 0, minute: Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3)) });

describe("çalışma saatleri ayrıştırma", () => {
  it("hafta içi / hafta sonu ve gece yarısı kapanış", () => {
    const r = parseHours("Hafta içi 08:00–23:00\nHafta sonu 09:00–00:00")!;
    expect(r).toEqual([
      { days: [1, 2, 3, 4, 5], open: 480, close: 1380 },
      { days: [6, 0], open: 540, close: 1440 },
    ]);
  });

  it("her gün, nokta ve tire biçimleri", () => {
    expect(parseHours("10.00 - 22.00")![0]).toMatchObject({ days: [0, 1, 2, 3, 4, 5, 6], open: 600, close: 1320 });
    expect(parseHours("Her gün 10:00-22:00")![0].days).toHaveLength(7);
  });

  it("gün aralığı, liste ve kapalı gün", () => {
    const r = parseHours("Pzt–Cuma 09:00–18:00\nCumartesi, Pazar 10:00–02:00\nPazartesi kapalı")!;
    expect(r[0].days).toEqual([1, 2, 3, 4, 5]);
    expect(r[1]).toMatchObject({ days: [6, 0], open: 600, close: 1560 });
    expect(r[2]).toEqual({ days: [1], open: null, close: null });
  });

  it("anlaşılmayan metinde tahmin yapmaz", () => {
    expect(parseHours("Mutfak 22:00'ye kadar")).toBeNull();
    expect(parseHours("Hafta içi 08:00–23:00 (bayramlarda kapalı)")).toBeNull();
    expect(parseHours("Sabahtan akşama")).toBeNull();
    expect(parseHours("")).toBeNull();
    expect(parseHours("Hafta içi 08:00–23:00\nBayramlarda sorunuz")).toBeNull();
  });
});

describe("açık / kapalı durumu", () => {
  const r = parseHours("Hafta içi 08:00–23:00\nHafta sonu 09:00–00:00")!;

  it("açıkken kapanış saati", () => {
    expect(openStatus(r, at(2, "12:30"))).toEqual({ open: true, title: "Şu an açık", detail: "Kapanış 23:00" });
    expect(openStatus(r, at(6, "23:30"))).toMatchObject({ open: true, detail: "Kapanış 00:00" });
  });

  it("kapalıyken bugünkü ya da sonraki açılış", () => {
    expect(openStatus(r, at(2, "07:00"))).toEqual({ open: false, title: "Şu an kapalı", detail: "Açılış 08:00" });
    expect(openStatus(r, at(2, "23:10"))).toMatchObject({ open: false, detail: "Yarın açılış 08:00" });
    expect(openStatus(r, at(5, "23:10"))).toMatchObject({ open: false, detail: "Yarın açılış 09:00" });
  });

  it("gece yarısını geçen saat ertesi gün de açık sayılır", () => {
    const late = parseHours("Cumartesi 10:00–02:00\nPazar kapalı")!;
    expect(openStatus(late, at(0, "01:30"))).toMatchObject({ open: true, detail: "Kapanış 02:00" });
    expect(openStatus(late, at(0, "03:00"))).toMatchObject({ open: false, detail: "Cumartesi açılış 10:00" });
  });

  it("İstanbul saatini kullanır", () => {
    // 2026-12-07 Pazartesi 21:30 UTC = 08 Aralık Salı 00:30 İstanbul
    expect(istanbulNow(new Date("2026-12-07T21:30:00Z"))).toEqual({ day: 2, minute: 30 });
  });
});
