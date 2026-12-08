import { randomUUID } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { TenantContext } from "@/server/auth/permissions";
import { ConflictError, NotFoundError, PermissionError, ValidationError } from "@/server/errors";
import { subscribe } from "@/server/realtime/listener";
import {
  addPayment,
  applyDiscount,
  closeCheck,
  getCheck,
  getFloor,
  getOrderMenu,
  getTableForWaiter,
  listClosedToday,
  listOpenChecks,
  refundPayment,
  removeDiscount,
  sendOrder,
  setBillRequested,
  voidCheck,
  voidOrderItem,
} from "@/server/services/checks";
import { ctxFor, ownerDb, setupTwoRestaurants, type RestaurantFixture } from "../helpers/fixtures";

let a: RestaurantFixture;
let b: RestaurantFixture;
let adminA: TenantContext;
let waiterA: TenantContext;
let cashierA: TenantContext;
let adminB: TenantContext;
let waiterB: TenantContext;
let ayran: { id: string };
let lahmacun: { id: string };
let table: { id: string };

async function addItem(f: RestaurantFixture, name: string, priceKurus: number) {
  return ownerDb.menuItem.create({
    data: { restaurantId: f.restaurant.id, categoryId: f.category.id, name, priceKurus, sortOrder: 10 },
  });
}

async function addTable(f: RestaurantFixture, name: string, branchId = f.branch.id) {
  return ownerDb.table.create({ data: { restaurantId: f.restaurant.id, branchId, name, sortOrder: 10 } });
}

function order(lines: { menuItemId: string; quantity: number; note?: string }[], tableId = table.id, branchId = a.branch.id) {
  return { branchId, tableId, clientRequestId: randomUUID(), items: lines };
}

beforeEach(async () => {
  ({ a, b } = await setupTwoRestaurants());
  [adminA, waiterA, cashierA, adminB, waiterB] = await Promise.all([
    ctxFor(a.admin),
    ctxFor(a.waiter),
    ctxFor(a.cashier),
    ctxFor(b.admin),
    ctxFor(b.waiter),
  ]);
  ayran = await addItem(a, "Ayran", 4500);
  lahmacun = await addItem(a, "Lahmacun", 11000);
  table = await addTable(a, "5");
});

afterAll(() => ownerDb.$disconnect());

async function cashierWithVoid() {
  await ownerDb.membership.updateMany({
    where: { userId: a.cashier.id, role: "CASHIER" },
    data: { canVoidAndDiscount: true },
  });
  return ctxFor(a.cashier);
}

describe("saatli fırsat (garson)", () => {
  it("fırsat geçerliyken sipariş fırsat fiyatından yazılır; garson menüsü de bu fiyatı gösterir", async () => {
    // Her gün tüm gün: testin çalıştığı saatten bağımsız olarak geçerli
    await ownerDb.menuItem.update({
      where: { id: ayran.id },
      data: { campaignPriceKurus: 3000, campaignStart: 0, campaignEnd: 1440, campaignLabel: "Fırsat" },
    });
    const menu = await getOrderMenu(waiterA, a.branch.id);
    expect(menu.flatMap((c) => c.items).find((i) => i.id === ayran.id)?.priceKurus).toBe(3000);
    const res = await sendOrder(waiterA, order([{ menuItemId: ayran.id, quantity: 2 }]));
    const check = await getCheck(waiterA, res.checkId);
    expect(check.subtotalKurus).toBe(6000);
  });
});

describe("sipariş gönderme (garson)", () => {
  it("boş masaya ilk sipariş hesap açar; fiyat ve ad kopyalanır, toplam hesaplanır", async () => {
    const res = await sendOrder(waiterA, order([{ menuItemId: ayran.id, quantity: 2, note: " soğuk " }, { menuItemId: lahmacun.id, quantity: 1 }]));
    expect(res.duplicate).toBe(false);
    const check = await getCheck(waiterA, res.checkId);
    expect(check).toMatchObject({ status: "OPEN", subtotalKurus: 20000, totalKurus: 20000, paidKurus: 0, remainingKurus: 20000 });
    expect(check.orders[0].items).toEqual(
      expect.arrayContaining([expect.objectContaining({ name: "Ayran", unitPriceKurus: 4500, quantity: 2, note: "soğuk" })]),
    );
    expect(check.orders[0].createdBy).toBe("a garson");
  });

  it("ikinci sipariş aynı hesaba eklenir; menü fiyatı sonradan değişse de eski kalem değişmez", async () => {
    const first = await sendOrder(waiterA, order([{ menuItemId: ayran.id, quantity: 1 }]));
    await ownerDb.menuItem.update({ where: { id: ayran.id }, data: { priceKurus: 6000 } });
    const second = await sendOrder(waiterA, order([{ menuItemId: ayran.id, quantity: 1 }]));
    expect(second.checkId).toBe(first.checkId);
    const check = await getCheck(cashierA, first.checkId);
    expect(check.orders.map((o) => o.items[0].unitPriceKurus)).toEqual([4500, 6000]);
    expect(check.totalKurus).toBe(10500);
  });

  it("aynı istek kimliği tekrar gelirse ikinci sipariş yazılmaz", async () => {
    const input = order([{ menuItemId: ayran.id, quantity: 1 }]);
    const first = await sendOrder(waiterA, input);
    const again = await sendOrder(waiterA, input);
    expect(again).toEqual({ ...first, duplicate: true });
    expect(await ownerDb.order.count({ where: { checkId: first.checkId } })).toBe(1);
  });

  it("aynı boş masaya eşzamanlı iki sipariş tek hesap açar", async () => {
    const [x, y] = await Promise.all([
      sendOrder(waiterA, order([{ menuItemId: ayran.id, quantity: 1 }])),
      sendOrder(adminA, order([{ menuItemId: lahmacun.id, quantity: 1 }])),
    ]);
    expect(x.checkId).toBe(y.checkId);
    expect((await getCheck(waiterA, x.checkId)).totalKurus).toBe(15500);
  });

  it("tükenen ürün gönderilemez; gizli ürün ve başka menünün ürünü reddedilir", async () => {
    await expect(sendOrder(waiterA, order([{ menuItemId: a.item.id, quantity: 1 }]))).rejects.toThrow(/tükendi/);
    const hidden = await ownerDb.menuItem.create({
      data: { restaurantId: a.restaurant.id, categoryId: a.category.id, name: "Gizli", priceKurus: 100, sortOrder: 9, isVisible: false },
    });
    await expect(sendOrder(waiterA, order([{ menuItemId: hidden.id, quantity: 1 }]))).rejects.toBeInstanceOf(ValidationError);
    await expect(sendOrder(waiterA, order([{ menuItemId: b.item.id, quantity: 1 }]))).rejects.toBeInstanceOf(ValidationError);
    expect(await ownerDb.check.count({ where: { tableId: table.id } })).toBe(0);
  });

  it("geçersiz girdi: boş sepet, sıfır adet, pasif masa", async () => {
    await expect(sendOrder(waiterA, order([]))).rejects.toThrow(/Sepet boş/);
    await expect(sendOrder(waiterA, order([{ menuItemId: ayran.id, quantity: 0 }]))).rejects.toThrow();
    await ownerDb.table.update({ where: { id: table.id }, data: { isActive: false } });
    await expect(sendOrder(waiterA, order([{ menuItemId: ayran.id, quantity: 1 }]))).rejects.toBeInstanceOf(NotFoundError);
  });

  it("yalnızca kasa rolü olan kullanıcı sipariş gönderemez; başka şubenin garsonu da gönderemez", async () => {
    await expect(sendOrder(cashierA, order([{ menuItemId: ayran.id, quantity: 1 }]))).rejects.toBeInstanceOf(PermissionError);
    const t2 = await addTable(a, "S1", a.branch2.id);
    await expect(
      sendOrder(waiterA, order([{ menuItemId: ayran.id, quantity: 1 }], t2.id, a.branch2.id)),
    ).rejects.toBeInstanceOf(PermissionError);
  });

  it("hesap istendi → kasada öne çıkar; yeni sipariş gelince masa yeniden 'dolu' olur", async () => {
    const { checkId } = await sendOrder(waiterA, order([{ menuItemId: ayran.id, quantity: 1 }]));
    await setBillRequested(waiterA, checkId, true);
    const list = await listOpenChecks(cashierA, a.branch.id);
    expect(list[0]).toMatchObject({ id: checkId, status: "BILL_REQUESTED" });

    await sendOrder(waiterA, order([{ menuItemId: ayran.id, quantity: 1 }]));
    expect((await getCheck(waiterA, checkId)).status).toBe("OPEN");
  });

  it("masa planı ve sipariş menüsü", async () => {
    const { checkId } = await sendOrder(waiterA, order([{ menuItemId: ayran.id, quantity: 1 }]));
    const floor = await getFloor(waiterA, a.branch.id);
    expect(floor.tables.find((t) => t.id === table.id)?.check).toMatchObject({ id: checkId, totalKurus: 4500 });
    const menu = await getOrderMenu(waiterA, a.branch.id);
    const items = menu.flatMap((c) => c.items);
    expect(items.find((i) => i.id === a.item.id)?.soldOut).toBe(true);
    expect(items.find((i) => i.id === ayran.id)?.soldOut).toBe(false);
    const view = await getTableForWaiter(waiterA, a.branch.id, table.id);
    expect(view.check?.id).toBe(checkId);
  });
});

describe("kasa: ödeme ve kapatma", () => {
  let checkId: string;
  beforeEach(async () => {
    ({ checkId } = await sendOrder(waiterA, order([{ menuItemId: lahmacun.id, quantity: 2 }]))); // 220,00
  });

  it("parçalı ödeme: kart + nakit (para üstüyle), sonra kapatma; masa boşalır", async () => {
    const card = await addPayment(cashierA, { checkId, method: "CARD", amountKurus: 10000 });
    expect(card.remainingKurus).toBe(12000);
    const cash = await addPayment(cashierA, { checkId, method: "CASH", amountKurus: 12000, tenderedKurus: 20000 });
    expect(cash).toMatchObject({ remainingKurus: 0, changeKurus: 8000 });
    await closeCheck(cashierA, checkId);

    const closed = await getCheck(cashierA, checkId);
    expect(closed).toMatchObject({ status: "CLOSED", paidKurus: 22000 });
    expect(closed.closedAt).toBeInstanceOf(Date);
    const floor = await getFloor(waiterA, a.branch.id);
    expect(floor.tables.find((t) => t.id === table.id)?.check).toBeNull();
    expect((await listClosedToday(cashierA, a.branch.id)).map((c) => c.id)).toContain(checkId);

    // Kapanan masaya yeni sipariş yeni hesap açar
    const next = await sendOrder(waiterA, order([{ menuItemId: ayran.id, quantity: 1 }]));
    expect(next.checkId).not.toBe(checkId);
  });

  it("kalandan fazla ödeme alınamaz; kart için verilen para girilemez; eksik ödemeyle kapatılamaz", async () => {
    await expect(addPayment(cashierA, { checkId, method: "CARD", amountKurus: 22001 })).rejects.toThrow(/Kalan tutardan fazla/);
    await expect(
      addPayment(cashierA, { checkId, method: "CARD", amountKurus: 100, tenderedKurus: 200 }),
    ).rejects.toThrow(/yalnızca nakitte/);
    await expect(
      addPayment(cashierA, { checkId, method: "CASH", amountKurus: 5000, tenderedKurus: 4000 }),
    ).rejects.toThrow(/az olamaz/);
    await addPayment(cashierA, { checkId, method: "CARD", amountKurus: 10000 });
    await expect(closeCheck(cashierA, checkId)).rejects.toBeInstanceOf(ConflictError);
  });

  it("eşzamanlı iki tam ödemeden yalnızca biri geçer", async () => {
    const results = await Promise.allSettled([
      addPayment(cashierA, { checkId, method: "CARD", amountKurus: 22000 }),
      addPayment(adminA, { checkId, method: "CASH", amountKurus: 22000 }),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect((await getCheck(cashierA, checkId)).paidKurus).toBe(22000);
  });

  it("garson ödeme alamaz, hesap kapatamaz", async () => {
    await expect(addPayment(waiterA, { checkId, method: "CASH", amountKurus: 100 })).rejects.toBeInstanceOf(PermissionError);
    await expect(closeCheck(waiterA, checkId)).rejects.toBeInstanceOf(PermissionError);
  });

  it("kapanmış hesaba ödeme, indirim ve iptal yapılamaz", async () => {
    await addPayment(cashierA, { checkId, method: "CARD", amountKurus: 22000 });
    await closeCheck(cashierA, checkId);
    await expect(addPayment(cashierA, { checkId, method: "CARD", amountKurus: 1 })).rejects.toBeInstanceOf(ConflictError);
    await expect(
      applyDiscount(adminA, { checkId, type: "AMOUNT", value: 100, reason: "deneme" }),
    ).rejects.toBeInstanceOf(ConflictError);
  });
});

describe("iptal, indirim, iade (yetkili)", () => {
  let checkId: string;
  let itemId: string;
  beforeEach(async () => {
    ({ checkId } = await sendOrder(waiterA, order([{ menuItemId: lahmacun.id, quantity: 3 }]))); // 330,00
    itemId = (await getCheck(waiterA, checkId)).orders[0].items[0].id;
  });

  it("yetkisiz kasiyer ve garson iptal/indirim yapamaz; yetkili kasiyer yapabilir", async () => {
    await expect(voidOrderItem(cashierA, { orderItemId: itemId, quantity: 1, reason: "yanlış" })).rejects.toBeInstanceOf(PermissionError);
    await expect(voidOrderItem(waiterA, { orderItemId: itemId, quantity: 1, reason: "yanlış" })).rejects.toBeInstanceOf(PermissionError);
    await expect(
      applyDiscount(cashierA, { checkId, type: "PERCENT", value: 1000, reason: "müdavim" }),
    ).rejects.toBeInstanceOf(PermissionError);

    const authorized = await cashierWithVoid();
    const totals = await voidOrderItem(authorized, { orderItemId: itemId, quantity: 1, reason: "yanlış ürün" });
    expect(totals.totalKurus).toBe(22000);
  });

  it("kalem iptali: miktar sınırı ve denetim kaydı", async () => {
    await expect(voidOrderItem(adminA, { orderItemId: itemId, quantity: 4, reason: "fazla" })).rejects.toThrow(/En fazla 3/);
    await voidOrderItem(adminA, { orderItemId: itemId, quantity: 2, reason: "müşteri vazgeçti" });
    const check = await getCheck(cashierA, checkId);
    expect(check.orders[0].items[0]).toMatchObject({ voidedQuantity: 2, voidReason: "müşteri vazgeçti" });
    expect(check.totalKurus).toBe(11000);
    const audit = await ownerDb.auditLog.findFirst({ where: { action: "ORDER_ITEM_VOID", entityId: itemId } });
    expect(audit).toMatchObject({ actorId: a.admin.id, branchId: a.branch.id, reason: "müşteri vazgeçti" });
  });

  it("yüzde ve tutar indirimi; kalem iptalinde yüzde indirim yeniden hesaplanır; indirim kaldırılır", async () => {
    await applyDiscount(adminA, { checkId, type: "PERCENT", value: 1000, reason: "müdavim" }); // %10 → 33,00
    let check = await getCheck(cashierA, checkId);
    expect(check).toMatchObject({ subtotalKurus: 33000, discountKurus: 3300, totalKurus: 29700 });

    await applyDiscount(adminA, { checkId, type: "AMOUNT", value: 50000, reason: "ikram" }); // kalanla sınırlı
    check = await getCheck(cashierA, checkId);
    expect(check.totalKurus).toBe(0);

    await removeDiscount(adminA, check.discounts[1].id);
    await voidOrderItem(adminA, { orderItemId: itemId, quantity: 1, reason: "iptal" });
    check = await getCheck(cashierA, checkId);
    expect(check).toMatchObject({ subtotalKurus: 22000, discountKurus: 2200, totalKurus: 19800 });
    expect(await ownerDb.auditLog.count({ where: { action: { in: ["DISCOUNT_APPLY", "DISCOUNT_REMOVE"] }, entityId: { in: check.discounts.map((d) => d.id) } } })).toBeGreaterThan(0);
  });

  it("%100 indirimli (ikram) hesap ödemesiz kapatılabilir", async () => {
    await applyDiscount(adminA, { checkId, type: "PERCENT", value: 10000, reason: "ikram" });
    await closeCheck(cashierA, checkId);
    expect((await getCheck(cashierA, checkId)).status).toBe("CLOSED");
  });

  it("ödenen tutar yeni toplamı aşacaksa iptal/indirim reddedilir ve hiçbir şey değişmez", async () => {
    await addPayment(cashierA, { checkId, method: "CARD", amountKurus: 30000 });
    await expect(voidOrderItem(adminA, { orderItemId: itemId, quantity: 1, reason: "iptal" })).rejects.toThrow(/iade/);
    await expect(applyDiscount(adminA, { checkId, type: "PERCENT", value: 2000, reason: "indirim" })).rejects.toThrow(/iade/);
    const check = await getCheck(cashierA, checkId);
    expect(check).toMatchObject({ totalKurus: 33000, discounts: [] });
    expect(check.orders[0].items[0].voidedQuantity).toBe(0);
    expect(await ownerDb.auditLog.count({ where: { action: "ORDER_ITEM_VOID" } })).toBe(0);
  });

  it("hesap iptali: ödeme varken reddedilir; iade sonrası iptal edilir, masa boşalır", async () => {
    const pay = await addPayment(cashierA, { checkId, method: "CASH", amountKurus: 10000 });
    await expect(voidCheck(adminA, { checkId, reason: "yanlış masa" })).rejects.toBeInstanceOf(ConflictError);
    await refundPayment(adminA, { paymentId: pay.paymentId, reason: "yanlış masa" });
    await voidCheck(adminA, { checkId, reason: "yanlış masa" });
    const check = await getCheck(cashierA, checkId);
    expect(check).toMatchObject({ status: "VOIDED", totalKurus: 0, paidKurus: 0 });
    expect(await ownerDb.auditLog.count({ where: { action: { in: ["CHECK_VOID", "PAYMENT_REFUND"] } } })).toBe(2);
    expect((await getFloor(waiterA, a.branch.id)).tables.find((t) => t.id === table.id)?.check).toBeNull();
  });

  it("kapanmış hesapta iade: ödenen düşer, hesap kapalı kalır; iki kez iade edilemez", async () => {
    const pay = await addPayment(cashierA, { checkId, method: "CARD", amountKurus: 33000 });
    await closeCheck(cashierA, checkId);
    await expect(refundPayment(cashierA, { paymentId: pay.paymentId, reason: "şikayet" })).rejects.toBeInstanceOf(PermissionError);
    await refundPayment(adminA, { paymentId: pay.paymentId, reason: "şikayet" });
    expect(await getCheck(cashierA, checkId)).toMatchObject({ status: "CLOSED", paidKurus: 0 });
    await expect(refundPayment(adminA, { paymentId: pay.paymentId, reason: "şikayet" })).rejects.toThrow(/zaten iade/);
    expect((await listClosedToday(cashierA, a.branch.id)).find((c) => c.id === checkId)?.hasRefund).toBe(true);
  });

  it("ürünü olmayan hesap kapatılamaz, iptal edilmelidir", async () => {
    await voidOrderItem(adminA, { orderItemId: itemId, quantity: 3, reason: "iptal" });
    await expect(closeCheck(cashierA, checkId)).rejects.toThrow(/iptal edin/);
  });
});

describe("izolasyon: B restoranının kullanıcıları A'nın hesabına dokunamaz", () => {
  let checkId: string;
  let itemId: string;
  let paymentId: string;
  beforeEach(async () => {
    ({ checkId } = await sendOrder(waiterA, order([{ menuItemId: lahmacun.id, quantity: 1 }])));
    itemId = (await getCheck(waiterA, checkId)).orders[0].items[0].id;
    ({ paymentId } = await addPayment(cashierA, { checkId, method: "CARD", amountKurus: 5000 }));
  });

  it("okuma: hesap, masa planı, menü, açık/kapanan listeler", async () => {
    await expect(getCheck(adminB, checkId)).rejects.toBeInstanceOf(NotFoundError);
    await expect(getFloor(adminB, a.branch.id)).rejects.toBeInstanceOf(NotFoundError);
    await expect(getFloor(waiterB, a.branch.id)).rejects.toBeInstanceOf(PermissionError);
    await expect(getOrderMenu(adminB, a.branch.id)).rejects.toBeInstanceOf(NotFoundError);
    await expect(listOpenChecks(adminB, a.branch.id)).rejects.toBeInstanceOf(NotFoundError);
    expect(await listClosedToday(adminB, a.branch.id)).toEqual([]);
    await expect(getTableForWaiter(adminB, a.branch.id, table.id)).rejects.toBeInstanceOf(NotFoundError);
  });

  it("yazma: sipariş, hesap isteme, ödeme, iptal, indirim, iade, kapatma — hepsi reddedilir, veri değişmez", async () => {
    const before = await ownerDb.check.findUniqueOrThrow({ where: { id: checkId } });
    const auditBefore = await ownerDb.auditLog.count();
    const attempts = [
      sendOrder(adminB, order([{ menuItemId: lahmacun.id, quantity: 1 }])),
      sendOrder(adminB, order([{ menuItemId: b.item.id, quantity: 1 }], table.id, a.branch.id)),
      setBillRequested(adminB, checkId, true),
      addPayment(adminB, { checkId, method: "CASH", amountKurus: 100 }),
      voidOrderItem(adminB, { orderItemId: itemId, quantity: 1, reason: "saldırı" }),
      applyDiscount(adminB, { checkId, type: "PERCENT", value: 10000, reason: "saldırı" }),
      refundPayment(adminB, { paymentId, reason: "saldırı" }),
      closeCheck(adminB, checkId),
      voidCheck(adminB, { checkId, reason: "saldırı" }),
    ];
    const results = await Promise.allSettled(attempts);
    for (const r of results) {
      expect(r.status).toBe("rejected");
      const reason = (r as PromiseRejectedResult).reason;
      expect(reason instanceof NotFoundError || reason instanceof PermissionError).toBe(true);
    }
    const after = await ownerDb.check.findUniqueOrThrow({ where: { id: checkId } });
    expect(after).toEqual(before);
    expect(await ownerDb.order.count({ where: { checkId } })).toBe(1);
    expect(await ownerDb.payment.findUniqueOrThrow({ where: { id: paymentId } })).toMatchObject({ refundedAt: null });
    expect(await ownerDb.auditLog.count()).toBe(auditBefore);
  });
});

describe("canlı olaylar (LISTEN/NOTIFY)", () => {
  function nextEvent(restaurantId: string, branchId: string, timeoutMs = 3000) {
    return new Promise<{ t: string; c?: string } | null>((resolve) => {
      let stop: (() => void) | undefined;
      const timer = setTimeout(() => {
        stop?.();
        resolve(null);
      }, timeoutMs);
      void subscribe(restaurantId, branchId, (e) => {
        if (e.t === "resync") return;
        clearTimeout(timer);
        stop?.();
        resolve(e);
      }).then((u) => (stop = u));
    });
  }

  it("sipariş commit edilince şube kanalına order.created yayınlanır", async () => {
    const pending = nextEvent(a.restaurant.id, a.branch.id);
    await new Promise((r) => setTimeout(r, 200)); // LISTEN bağlantısı kurulsun
    const { checkId } = await sendOrder(waiterA, order([{ menuItemId: ayran.id, quantity: 1 }]));
    expect(await pending).toMatchObject({ t: "order.created", c: checkId });
  });

  it("başarısız (geri alınan) işlem olay üretmez; başka restoranın aboneleri olay almaz", async () => {
    const pendingA = nextEvent(a.restaurant.id, a.branch.id, 1000);
    const pendingB = nextEvent(b.restaurant.id, b.branch.id, 1000);
    await new Promise((r) => setTimeout(r, 200));
    const { checkId } = await sendOrder(waiterA, order([{ menuItemId: ayran.id, quantity: 1 }]));
    expect(await pendingB).toBeNull();
    await pendingA;

    const pendingFail = nextEvent(a.restaurant.id, a.branch.id, 1000);
    await new Promise((r) => setTimeout(r, 200));
    await addPayment(cashierA, { checkId, method: "CARD", amountKurus: 4500 });
    // fazla ödeme denemesi reddedilir; yalnızca ilk ödemenin olayı gelmiş olmalı
    expect(await pendingFail).toMatchObject({ t: "payment.created" });
    const none = nextEvent(a.restaurant.id, a.branch.id, 800);
    await new Promise((r) => setTimeout(r, 200));
    await expect(addPayment(cashierA, { checkId, method: "CARD", amountKurus: 1 })).rejects.toThrow();
    expect(await none).toBeNull();
  });
});
