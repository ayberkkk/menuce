import { describe, expect, it } from "vitest";
import { describeAudit } from "@/lib/audit-format";

describe("denetim kaydı özeti", () => {
  it("para işlemlerini okunur yazar", () => {
    expect(
      describeAudit("ORDER_ITEM_VOID", { name: "Ayran", voidedQuantity: 0, totalKurus: 9000 }, { voidedQuantity: 2, amountKurus: 9000, totalKurus: 0 }),
    ).toBe("Ayran: 2 adet iptal (₺90,00) · hesap ₺90,00 → ₺0,00");
    expect(describeAudit("DISCOUNT_APPLY", { totalKurus: 10000 }, { type: "PERCENT", value: 1250, amountKurus: 1250, totalKurus: 8750 })).toBe(
      "%12.5 indirim (₺12,50) · hesap ₺100,00 → ₺87,50",
    );
    expect(describeAudit("PAYMENT_REFUND", { amountKurus: 5000, method: "CARD", checkStatus: "CLOSED" }, { paidKurus: 0 })).toBe(
      "Kart ödeme iade edildi (₺50,00) · kapanmış hesap",
    );
    expect(describeAudit("PRICE_CHANGE", { name: "Ezme", priceKurus: 8500 }, { priceKurus: 9250 })).toBe("Ezme: ₺85,00 → ₺92,50");
  });

  it("eksik veya bozuk alanlarda çökmez", () => {
    expect(describeAudit("DISCOUNT_APPLY", null, null)).toContain("indirim");
    expect(describeAudit("STAFF_UPDATE", "garip", [1, 2])).toBe("Personel bilgileri");
    expect(describeAudit("STAFF_UPDATE", null, { passwordReset: true })).toBe("Şifre sıfırlandı");
  });
});
