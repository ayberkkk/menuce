import "server-only";
import { kurusCell, type CsvCell } from "@/lib/csv";
import type { Report } from "@/server/services/reports";

/** Rapor tabloları ve CSV dosya adları (URL'deki `rapor` değeri). */
export const REPORT_TABLES = {
  ozet: "Özet",
  ciro: "Ciro",
  odeme: "Ödeme yöntemleri",
  urunler: "En çok satanlar",
  garsonlar: "Garson bazında satış",
  saatlik: "Saatlik yoğunluk",
  istisnalar: "İptal, indirim ve iadeler",
} as const;

export type ReportTable = keyof typeof REPORT_TABLES;

export const METHOD_LABEL = { CASH: "Nakit", CARD: "Kart" } as const;

export const EXCEPTION_LABEL = {
  ORDER_ITEM_VOID: "Kalem iptali",
  CHECK_VOID: "Hesap iptali",
  DISCOUNT_APPLY: "İndirim",
  DISCOUNT_REMOVE: "İndirim kaldırma",
  PAYMENT_REFUND: "İade",
} as const;

const dateTime = new Intl.DateTimeFormat("tr-TR", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "Europe/Istanbul",
});

export function isReportTable(v: string | null): v is ReportTable {
  return v !== null && Object.hasOwn(REPORT_TABLES, v);
}

export function reportTableRows(report: Report, table: ReportTable): CsvCell[][] {
  const s = report.summary;
  switch (table) {
    case "ozet":
      return [
        ["Ölçü", "Değer"],
        ["Ciro (TL)", kurusCell(s.revenueKurus)],
        ["Brüt satış (TL)", kurusCell(s.grossKurus)],
        ["İndirim (TL)", kurusCell(s.discountKurus)],
        ["Kapanan hesap", s.closedChecks],
        ["Ortalama hesap (TL)", kurusCell(s.averageCheckKurus)],
        ["İptal edilen hesap", s.voidedChecks],
        ["İptal edilen kalemler (TL)", kurusCell(s.voidedItemsKurus)],
        ["İade (TL)", kurusCell(s.refundKurus)],
        ["İade adedi", s.refundCount],
      ];
    case "ciro":
      return [
        [report.granularity === "day" ? "Gün" : "Ay", "Ciro (TL)", "Kapanan hesap"],
        ...report.series.map((p) => [p.bucket, kurusCell(p.revenueKurus), p.checks]),
      ];
    case "odeme":
      return [
        ["Yöntem", "Tutar (TL)", "Ödeme adedi"],
        ...report.methods.map((m) => [METHOD_LABEL[m.method], kurusCell(m.amountKurus), m.count]),
      ];
    case "urunler":
      return [
        ["Ürün", "Adet", "Brüt satış (TL)"],
        ...report.products.map((p) => [p.name, p.quantity, kurusCell(p.grossKurus)]),
      ];
    case "garsonlar":
      return [
        ["Personel", "Sipariş", "Hesap", "Brüt satış (TL)"],
        ...report.waiters.map((w) => [w.name, w.orders, w.checks, kurusCell(w.grossKurus)]),
      ];
    case "saatlik":
      return [
        ["Saat", "Sipariş", "Brüt satış (TL)"],
        ...report.hours.map((h) => [`${String(h.hour).padStart(2, "0")}:00`, h.orders, kurusCell(h.grossKurus)]),
      ];
    case "istisnalar":
      return [
        ["Tarih", "İşlem", "Şube", "Personel", "Konu", "Tutar (TL)", "Gerekçe"],
        ...report.exceptions.map((e) => [
          dateTime.format(e.at),
          EXCEPTION_LABEL[e.action],
          e.branchName,
          e.actorName,
          e.subject,
          e.amountKurus === null ? null : kurusCell(e.amountKurus),
          e.reason,
        ]),
      ];
  }
}
