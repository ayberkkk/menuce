import type { AUDIT_ACTIONS } from "./schemas";
import { formatKurus } from "./money";

/** Denetim kaydı işlemlerinin Türkçe adları ve kaydın tek satırlık özeti. */
export type AuditActionName = (typeof AUDIT_ACTIONS)[number];

export const AUDIT_LABEL: Record<AuditActionName, string> = {
  ORDER_ITEM_VOID: "Kalem iptali",
  CHECK_VOID: "Hesap iptali",
  DISCOUNT_APPLY: "İndirim",
  DISCOUNT_REMOVE: "İndirim kaldırma",
  PAYMENT_REFUND: "İade",
  PRICE_CHANGE: "Fiyat değişikliği",
  MENU_COPY: "Menü kopyalama",
  STAFF_CREATE: "Personel ekleme",
  STAFF_UPDATE: "Personel güncelleme",
  STAFF_DEACTIVATE: "Personel pasifleştirme",
  RESTAURANT_CREATE: "Restoran oluşturma",
  RESTAURANT_STATUS_CHANGE: "Restoran durumu",
  SUBSCRIPTION_PAYMENT: "Abonelik ödemesi",
};

/** Para/iptal içeren işlemler (listede vurgulanır). */
export const MONEY_ACTIONS = new Set<AuditActionName>([
  "ORDER_ITEM_VOID",
  "CHECK_VOID",
  "DISCOUNT_APPLY",
  "DISCOUNT_REMOVE",
  "PAYMENT_REFUND",
  "PRICE_CHANGE",
]);

type J = Record<string, unknown> | null | undefined;
const asObj = (v: unknown): J => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null);
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const str = (v: unknown) => (typeof v === "string" ? v : null);
const money = (v: unknown) => (num(v) === null ? "?" : formatKurus(num(v)!));

export function describeAudit(action: AuditActionName, beforeRaw: unknown, afterRaw: unknown): string {
  const before = asObj(beforeRaw);
  const after = asObj(afterRaw);
  switch (action) {
    case "ORDER_ITEM_VOID": {
      const qty = (num(after?.voidedQuantity) ?? 0) - (num(before?.voidedQuantity) ?? 0);
      return `${str(before?.name) ?? "Kalem"}: ${qty} adet iptal (${money(after?.amountKurus)}) · hesap ${money(before?.totalKurus)} → ${money(after?.totalKurus)}`;
    }
    case "CHECK_VOID":
      return `Hesap iptal edildi · ara toplam ${money(before?.subtotalKurus)}`;
    case "DISCOUNT_APPLY": {
      const kind = after?.type === "PERCENT" ? `%${(num(after?.value) ?? 0) / 100}` : "Tutar";
      return `${kind} indirim (${money(after?.amountKurus)}) · hesap ${money(before?.totalKurus)} → ${money(after?.totalKurus)}`;
    }
    case "DISCOUNT_REMOVE":
      return `İndirim kaldırıldı (${money(before?.amountKurus)}) · hesap ${money(before?.totalKurus)} → ${money(after?.totalKurus)}`;
    case "PAYMENT_REFUND": {
      const method = before?.method === "CASH" ? "Nakit" : before?.method === "CARD" ? "Kart" : "Ödeme";
      return `${method} ödeme iade edildi (${money(before?.amountKurus)})${before?.checkStatus === "CLOSED" ? " · kapanmış hesap" : ""}`;
    }
    case "PRICE_CHANGE":
      return `${str(before?.name) ?? "Ürün"}: ${money(before?.priceKurus)} → ${money(after?.priceKurus)}`;
    case "MENU_COPY":
      return `"${str(after?.name) ?? "Menü"}" oluşturuldu · ${num(after?.categories) ?? "?"} kategori, ${num(after?.items) ?? "?"} ürün`;
    case "STAFF_CREATE":
    case "STAFF_UPDATE": {
      if (after?.passwordReset) return "Şifre sıfırlandı";
      if (typeof after?.isActive === "boolean") return after.isActive ? "Hesap yeniden etkinleştirildi" : "Hesap pasifleştirildi";
      const parts = [str(after?.name), str(after?.email)].filter(Boolean);
      if (after?.isAdmin) parts.push("yönetici");
      const assignments = Array.isArray(after?.assignments) ? after.assignments.length : 0;
      if (assignments) parts.push(`${assignments} şube ataması`);
      return parts.join(" · ") || "Personel bilgileri";
    }
    case "STAFF_DEACTIVATE":
      return "Hesap pasifleştirildi";
    case "RESTAURANT_CREATE":
      return `${str(after?.name) ?? "Restoran"} oluşturuldu${after?.source === "kayit" ? " (kayıt formundan)" : ""}`;
    case "RESTAURANT_STATUS_CHANGE":
      return after?.isActive ? "Restoran etkinleştirildi" : "Restoran pasifleştirildi";
    case "SUBSCRIPTION_PAYMENT": {
      const until = str(after?.paidUntil);
      return until ? `Aylık abonelik ödemesi alındı · ${new Date(until).toLocaleDateString("tr-TR", { timeZone: "Europe/Istanbul" })} tarihine kadar` : "Aylık abonelik ödemesi alındı";
    }
  }
}
