import { randomUUID } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { TenantContext } from "@/server/auth/permissions";
import { NotFoundError, PermissionError } from "@/server/errors";
import { istanbulIsoDate } from "@/lib/time";
import {
  addPayment,
  applyDiscount,
  closeCheck,
  refundPayment,
  sendOrder,
  voidOrderItem,
  getCheck,
} from "@/server/services/checks";
import { AUDIT_PAGE_SIZE, getReport, granularityFor, listAuditLog } from "@/server/services/reports";
import { REPORT_TABLES, reportTableRows, type ReportTable } from "@/server/reports/export";
import { toCsv } from "@/lib/csv";
import { ctxFor, ownerDb, setupTwoRestaurants, type RestaurantFixture } from "../helpers/fixtures";

let a: RestaurantFixture;
let b: RestaurantFixture;
let adminA: TenantContext;
let waiterA: TenantContext;
let cashierA: TenantContext;
let adminB: TenantContext;
let ayran: { id: string };
let lahmacun: { id: string };
let today: string;

async function addItem(f: RestaurantFixture, name: string, priceKurus: number) {
  return ownerDb.menuItem.create({
    data: { restaurantId: f.restaurant.id, categoryId: f.category.id, name, priceKurus, sortOrder: 10 },
  });
}

async function newTable(name: string, branchId = a.branch.id) {
  return ownerDb.table.create({ data: { restaurantId: a.restaurant.id, branchId, name, sortOrder: 10 } });
}

/** Masaya sipariş verir, verilen yöntemle tamamını öder ve kapatır. */
async function sellAndClose(
  lines: { menuItemId: string; quantity: number }[],
  method: "CASH" | "CARD",
  opts: { branchId?: string; by?: TenantContext; discountPercentBp?: number } = {},
) {
  const branchId = opts.branchId ?? a.branch.id;
  const table = await newTable(randomUUID().slice(0, 6), branchId);
  const { checkId } = await sendOrder(opts.by ?? waiterA, {
    branchId,
    tableId: table.id,
    clientRequestId: randomUUID(),
    items: lines,
  });
  if (opts.discountPercentBp) {
    await applyDiscount(adminA, { checkId, type: "PERCENT", value: opts.discountPercentBp, reason: "müdavim" });
  }
  const { remainingKurus } = await getCheck(adminA, checkId);
  const pay = await addPayment(adminA, { checkId, method, amountKurus: remainingKurus });
  await closeCheck(adminA, checkId);
  return { checkId, paymentId: pay.paymentId };
}

beforeEach(async () => {
  ({ a, b } = await setupTwoRestaurants());
  [adminA, waiterA, cashierA, adminB] = await Promise.all([
    ctxFor(a.admin),
    ctxFor(a.waiter),
    ctxFor(a.cashier),
    ctxFor(b.admin),
  ]);
  ayran = await addItem(a, "Ayran", 4500);
  lahmacun = await addItem(a, "Lahmacun", 11000);
  today = istanbulIsoDate();
});

afterAll(() => ownerDb.$disconnect());

describe("rapor hesapları", () => {
  it("ciro, brüt satış, indirim, ödeme yöntemi, ürün, garson ve saat kırılımları", async () => {
    await sellAndClose([{ menuItemId: lahmacun.id, quantity: 2 }], "CARD"); // 220,00
    await sellAndClose([{ menuItemId: ayran.id, quantity: 1 }], "CASH", { discountPercentBp: 1000 }); // 45,00 − %10 = 40,50
    // Açık hesap rapora girmez
    const open = await newTable("açık");
    await sendOrder(waiterA, { branchId: a.branch.id, tableId: open.id, clientRequestId: randomUUID(), items: [{ menuItemId: lahmacun.id, quantity: 5 }] });

    const r = await getReport(adminA, { from: today, to: today });
    expect(r.summary).toMatchObject({
      revenueKurus: 26050,
      grossKurus: 26500,
      discountKurus: 450,
      closedChecks: 2,
      averageCheckKurus: 13025,
      voidedChecks: 0,
      refundKurus: 0,
    });
    expect(r.granularity).toBe("day");
    expect(r.series).toEqual([{ bucket: today, revenueKurus: 26050, checks: 2 }]);
    expect(r.methods).toEqual([
      { method: "CASH", amountKurus: 4050, count: 1 },
      { method: "CARD", amountKurus: 22000, count: 1 },
    ]);
    expect(r.products).toEqual([
      { menuItemId: lahmacun.id, name: "Lahmacun", quantity: 2, grossKurus: 22000 },
      { menuItemId: ayran.id, name: "Ayran", quantity: 1, grossKurus: 4500 },
    ]);
    expect(r.waiters).toEqual([{ userId: a.waiter.id, name: "a garson", orders: 2, checks: 2, grossKurus: 26500 }]);
    expect(r.hours).toHaveLength(24);
    expect(r.hours.reduce((s, h) => s + h.orders, 0)).toBe(2);
    // Fixture'ın kendi indirim kaydı (gerekçesiz) + bizim indirimimiz
    const ours = r.exceptions.filter((e) => e.reason === "müdavim");
    expect(ours).toHaveLength(1);
    expect(ours[0]).toMatchObject({ action: "DISCOUNT_APPLY", amountKurus: 450, actorName: "a yonetici", branchName: "Merkez" });
  });

  it("iade cirodan düşer ve iade listesinde görünür; iptal edilen kalem satışa girmez", async () => {
    const table = await newTable("9");
    const { checkId } = await sendOrder(waiterA, {
      branchId: a.branch.id,
      tableId: table.id,
      clientRequestId: randomUUID(),
      items: [{ menuItemId: lahmacun.id, quantity: 2 }],
    });
    const itemId = (await getCheck(adminA, checkId)).orders[0].items[0].id;
    await voidOrderItem(adminA, { orderItemId: itemId, quantity: 1, reason: "yanlış sipariş" });
    const { paymentId } = await addPayment(cashierA, { checkId, method: "CARD", amountKurus: 11000 });
    await closeCheck(cashierA, checkId);
    await refundPayment(adminA, { paymentId, reason: "şikayet" });

    const r = await getReport(adminA, { from: today, to: today });
    expect(r.summary).toMatchObject({
      revenueKurus: 0,
      grossKurus: 11000,
      closedChecks: 1,
      voidedItemsKurus: 11000,
      refundKurus: 11000,
      refundCount: 1,
    });
    expect(r.methods.find((m) => m.method === "CARD")).toMatchObject({ amountKurus: 0, count: 0 });
    expect(r.products).toEqual([{ menuItemId: lahmacun.id, name: "Lahmacun", quantity: 1, grossKurus: 11000 }]);
    const byAction = Object.fromEntries(r.exceptions.map((e) => [e.action, e]));
    expect(byAction.ORDER_ITEM_VOID).toMatchObject({ subject: "Lahmacun", amountKurus: 11000, reason: "yanlış sipariş" });
    expect(byAction.PAYMENT_REFUND).toMatchObject({ subject: "Kart", amountKurus: 11000, reason: "şikayet" });
  });

  it("gün sınırı İstanbul saatine göre: 23:59 ve 00:01 farklı günlere düşer", async () => {
    const x = await sellAndClose([{ menuItemId: ayran.id, quantity: 1 }], "CASH");
    const y = await sellAndClose([{ menuItemId: lahmacun.id, quantity: 1 }], "CASH");
    // 10 Mart 23:59 ve 11 Mart 00:01 (İstanbul, UTC+3)
    await ownerDb.check.update({ where: { id: x.checkId }, data: { closedAt: new Date("2026-03-10T20:59:00Z") } });
    await ownerDb.check.update({ where: { id: y.checkId }, data: { closedAt: new Date("2026-03-10T21:01:00Z") } });

    const day10 = await getReport(adminA, { from: "2026-03-10", to: "2026-03-10" });
    expect(day10.summary).toMatchObject({ closedChecks: 1, revenueKurus: 4500 });
    const both = await getReport(adminA, { from: "2026-03-10", to: "2026-03-11" });
    expect(both.series).toEqual([
      { bucket: "2026-03-10", revenueKurus: 4500, checks: 1 },
      { bucket: "2026-03-11", revenueKurus: 11000, checks: 1 },
    ]);
  });

  it("uzun aralık aylık gruplanır, boş aylar sıfırla doldurulur", async () => {
    const x = await sellAndClose([{ menuItemId: ayran.id, quantity: 1 }], "CASH");
    await ownerDb.check.update({ where: { id: x.checkId }, data: { closedAt: new Date("2026-03-15T09:00:00Z") } });
    expect(granularityFor("2026-01-01", "2026-03-03")).toBe("day");
    expect(granularityFor("2026-01-01", "2026-03-04")).toBe("month");
    const r = await getReport(adminA, { from: "2026-01-01", to: "2026-06-30" });
    expect(r.granularity).toBe("month");
    expect(r.series.map((s) => [s.bucket, s.revenueKurus])).toEqual([
      ["2026-01", 0],
      ["2026-02", 0],
      ["2026-03", 4500],
      ["2026-04", 0],
      ["2026-05", 0],
      ["2026-06", 0],
    ]);
  });

  it("şube filtresi yalnızca o şubeyi sayar", async () => {
    await sellAndClose([{ menuItemId: ayran.id, quantity: 1 }], "CASH");
    await sellAndClose([{ menuItemId: lahmacun.id, quantity: 1 }], "CARD", { branchId: a.branch2.id, by: adminA });
    const merkez = await getReport(adminA, { from: today, to: today, branchId: a.branch.id });
    expect(merkez).toMatchObject({ branchName: "Merkez", summary: { revenueKurus: 4500, closedChecks: 1 } });
    const sahil = await getReport(adminA, { from: today, to: today, branchId: a.branch2.id });
    expect(sahil.summary.revenueKurus).toBe(11000);
    const all = await getReport(adminA, { from: today, to: today, branchId: "" });
    expect(all.summary.revenueKurus).toBe(15500);
  });

  it("geçersiz filtre: ters aralık, 366 günden uzun, olmayan tarih", async () => {
    await expect(getReport(adminA, { from: "2026-03-02", to: "2026-03-01" })).rejects.toThrow(/sonra olamaz/);
    await expect(getReport(adminA, { from: "2025-01-01", to: "2026-01-02" })).rejects.toThrow(/366/);
    await expect(getReport(adminA, { from: "2026-02-30", to: "2026-03-01" })).rejects.toThrow(/Geçersiz tarih/);
  });

  it("yalnızca restoran yöneticisi rapor ve denetim kaydı görür", async () => {
    await expect(getReport(waiterA, { from: today, to: today })).rejects.toBeInstanceOf(PermissionError);
    await expect(getReport(cashierA, { from: today, to: today })).rejects.toBeInstanceOf(PermissionError);
    await expect(listAuditLog(cashierA, { from: today, to: today })).rejects.toBeInstanceOf(PermissionError);
  });
});

describe("CSV dışa aktarma", () => {
  it("her tablo başlık satırıyla ve Türkçe sayı biçimiyle çıkar", async () => {
    await sellAndClose([{ menuItemId: lahmacun.id, quantity: 2 }], "CARD", { discountPercentBp: 1000 });
    const r = await getReport(adminA, { from: today, to: today });
    for (const table of Object.keys(REPORT_TABLES) as ReportTable[]) {
      const rows = reportTableRows(r, table);
      expect(rows.length).toBeGreaterThan(0);
      expect(rows.every((row) => row.length === rows[0].length)).toBe(true);
    }
    const ozet = toCsv(reportTableRows(r, "ozet"));
    expect(ozet).toContain("Ciro (TL);198,00\r\n");
    expect(ozet).toContain("İndirim (TL);22,00\r\n");
    expect(toCsv(reportTableRows(r, "urunler"))).toContain("Lahmacun;2;220,00");
    expect(toCsv(reportTableRows(r, "odeme"))).toContain("Kart;198,00;1");
  });
});

describe("denetim kaydı listesi", () => {
  it("sayfalama, işlem türü ve şube filtresi", async () => {
    await ownerDb.auditLog.createMany({
      data: Array.from({ length: AUDIT_PAGE_SIZE + 5 }, (_, i) => ({
        restaurantId: a.restaurant.id,
        actorId: a.admin.id,
        action: "STAFF_UPDATE" as const,
        entityType: "User",
        entityId: `u${i}`,
        createdAt: new Date(Date.now() - i * 1000),
      })),
    });
    await sellAndClose([{ menuItemId: ayran.id, quantity: 1 }], "CASH", { discountPercentBp: 500 });

    const first = await listAuditLog(adminA, { from: today, to: today });
    expect(first.rows).toHaveLength(AUDIT_PAGE_SIZE);
    expect(first.rows[0]).toMatchObject({ action: "DISCOUNT_APPLY", actorName: "a yonetici", branchName: "Merkez" });
    expect(first.nextCursor).not.toBeNull();
    const second = await listAuditLog(adminA, { from: today, to: today, cursor: first.nextCursor });
    // 55 personel kaydı + bizim indirimimiz + fixture'ın indirim kaydı
    expect(second.rows).toHaveLength(7);
    expect(second.nextCursor).toBeNull();
    expect(new Set([...first.rows, ...second.rows].map((r) => r.id)).size).toBe(AUDIT_PAGE_SIZE + 7);

    const discounts = await listAuditLog(adminA, { from: today, to: today, action: "DISCOUNT_APPLY" });
    expect(discounts.rows).toHaveLength(2);
    expect(await listAuditLog(adminA, { from: today, to: today, action: "" })).toMatchObject({ nextCursor: expect.any(String) });
    const branch2 = await listAuditLog(adminA, { from: today, to: today, branchId: a.branch2.id });
    expect(branch2.rows).toHaveLength(0);
  });
});

describe("izolasyon: B restoranının yöneticisi A'nın raporunu ve denetim kaydını göremez", () => {
  beforeEach(async () => {
    await sellAndClose([{ menuItemId: lahmacun.id, quantity: 3 }], "CARD", { discountPercentBp: 1000 });
  });

  it("B'nin raporu A'nın satışlarını içermez", async () => {
    const r = await getReport(adminB, { from: today, to: today });
    expect(r.summary).toMatchObject({ revenueKurus: 0, closedChecks: 0, grossKurus: 0, refundKurus: 0 });
    expect(r.products).toEqual([]);
    expect(r.waiters).toEqual([]);
    // Yalnızca B'nin fixture kaydı görünür; A'nın hiçbir kaydı yok
    const aIds = new Set((await ownerDb.auditLog.findMany({ where: { restaurantId: a.restaurant.id } })).map((l) => l.id));
    expect(aIds.size).toBeGreaterThan(0);
    expect(r.exceptions.some((e) => aIds.has(e.id))).toBe(false);
    expect(r.exceptions.every((e) => e.actorName === "b yonetici")).toBe(true);
    expect(r.methods.every((m) => m.amountKurus === 0)).toBe(true);
  });

  it("A'nın şubesiyle filtrelemek bulunamadı döner; denetim kaydı boş", async () => {
    await expect(getReport(adminB, { from: today, to: today, branchId: a.branch.id })).rejects.toBeInstanceOf(NotFoundError);
    await expect(listAuditLog(adminB, { from: today, to: today, branchId: a.branch.id })).rejects.toBeInstanceOf(NotFoundError);
    const log = await listAuditLog(adminB, { from: today, to: today });
    const bIds = new Set((await ownerDb.auditLog.findMany({ where: { restaurantId: b.restaurant.id } })).map((l) => l.id));
    expect(log.rows.map((r) => r.id).sort()).toEqual([...bIds].sort());
    // A'nın kaydını imleç olarak vermek de bir şey döndürmez
    const aLog = await listAuditLog(adminA, { from: today, to: today });
    const viaCursor = await listAuditLog(adminB, { from: today, to: today, cursor: aLog.rows[0].id });
    expect(viaCursor.rows).toEqual([]);
  });
});
