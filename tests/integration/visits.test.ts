import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { classifyVisit, recordMenuVisit } from "@/server/services/public/visit";
import { getVisitStats } from "@/server/services/visits";
import { ctxFor, ownerDb, setupTwoRestaurants, type RestaurantFixture } from "../helpers/fixtures";

let a: RestaurantFixture;
let b: RestaurantFixture;

beforeEach(async () => {
  ({ a, b } = await setupTwoRestaurants());
  await ownerDb.menuVisitStat.deleteMany();
});

afterAll(() => ownerDb.$disconnect());

// 2026-12-07 Pazartesi 20:15 Türkiye saati
const NOW = new Date("2026-12-07T17:15:00Z");

describe("menü ziyaret sayacı", () => {
  it("kaynak ipucu ve yönlendiren adres doğru sınıflanır", () => {
    expect(classifyVisit("qr", null)).toBe("QR");
    expect(classifyVisit("table", "https://www.google.com/")).toBe("TABLE");
    expect(classifyVisit(undefined, "https://www.google.com.tr/search?q=x")).toBe("GOOGLE");
    expect(classifyVisit(undefined, "https://maps.app.goo.gl/abc")).toBe("GOOGLE");
    expect(classifyVisit(undefined, "https://l.instagram.com/")).toBe("LINK");
    expect(classifyVisit(undefined, "geçersiz")).toBe("LINK");
    expect(classifyVisit("bilinmeyen", null)).toBe("LINK");
  });

  it("aynı saat ve kaynak tek satırda toplanır; gün/saat Türkiye saatidir", async () => {
    expect(await recordMenuVisit("a-restoran", "merkez", "QR", NOW)).toBe(true);
    expect(await recordMenuVisit("a-restoran", "merkez", "QR", NOW)).toBe(true);
    expect(await recordMenuVisit("a-restoran", "merkez", "GOOGLE", NOW)).toBe(true);
    const rows = await ownerDb.menuVisitStat.findMany({ where: { branchId: a.branch.id }, orderBy: { source: "asc" } });
    expect(rows.map((r) => [r.source, r.hour, r.count, r.day.toISOString().slice(0, 10)])).toEqual([
      ["QR", 20, 2, "2026-12-07"],
      ["GOOGLE", 20, 1, "2026-12-07"],
    ]);
    expect(rows.every((r) => r.restaurantId === a.restaurant.id)).toBe(true);
  });

  it("pasif şube ve olmayan adres sayılmaz", async () => {
    await ownerDb.branch.update({ where: { id: a.branch.id }, data: { isActive: false } });
    expect(await recordMenuVisit("a-restoran", "merkez", "QR", NOW)).toBe(false);
    expect(await recordMenuVisit("yok", "merkez", "QR", NOW)).toBe(false);
    expect(await ownerDb.menuVisitStat.count()).toBe(0);
  });

  it("istatistik: günlük seri, saat ve kaynak dağılımı", async () => {
    await recordMenuVisit("a-restoran", "merkez", "QR", NOW);
    await recordMenuVisit("a-restoran", "merkez", "TABLE", NOW);
    await recordMenuVisit("a-restoran", "merkez", "QR", new Date("2026-12-05T09:00:00Z")); // 5 Aralık 12:00
    const stats = await getVisitStats(await ctxFor(a.admin), { days: 7 }, NOW);
    expect(stats.total).toBe(3);
    expect(stats.daily).toHaveLength(7);
    expect(stats.daily.at(-1)).toEqual({ day: "2026-12-07", count: 2 });
    expect(stats.daily.find((d) => d.day === "2026-12-05")?.count).toBe(1);
    expect(stats.hourly[20]).toBe(2);
    expect(stats.hourly[12]).toBe(1);
    expect(stats.bySource).toEqual({ QR: 2, TABLE: 1, GOOGLE: 0, LINK: 0 });
  });

  it("B restoranının yöneticisi A'nın ziyaretlerini görmez; garson istatistiği göremez", async () => {
    await recordMenuVisit("a-restoran", "merkez", "QR", NOW);
    const statsB = await getVisitStats(await ctxFor(b.admin), { days: 7 }, NOW);
    expect(statsB.total).toBe(0);
    expect(statsB.byBranch.every((x) => x.branchId !== a.branch.id)).toBe(true);
    // A'nın şubesini filtre olarak vermek de bir şey göstermez
    const filtered = await getVisitStats(await ctxFor(b.admin), { days: 7, branchId: a.branch.id }, NOW);
    expect(filtered.total).toBe(0);
    await expect(getVisitStats(await ctxFor(a.waiter), { days: 7 }, NOW)).rejects.toThrow();
  });
});
