import { afterAll, beforeEach, describe, expect, it } from "vitest";
import QRCode from "qrcode";
import sharp from "sharp";
import type { TenantContext } from "@/server/auth/permissions";
import { NotFoundError, PermissionError } from "@/server/errors";
import { renderQrPng, renderTableCardsPdf, tableLabel } from "@/server/qr/render";
import { getBranchQrInfo } from "@/server/services/qr";
import { ctxFor, ownerDb, setupTwoRestaurants, type RestaurantFixture } from "../helpers/fixtures";

let a: RestaurantFixture;
let b: RestaurantFixture;
let adminA: TenantContext;

beforeEach(async () => {
  ({ a, b } = await setupTwoRestaurants());
  adminA = await ctxFor(a.admin);
});

afterAll(() => ownerDb.$disconnect());

describe("getBranchQrInfo", () => {
  it("yönetici şube adresi ve aktif masaları alır", async () => {
    await ownerDb.table.create({ data: { restaurantId: a.restaurant.id, branchId: a.branch.id, name: "2", sortOrder: 1 } });
    await ownerDb.table.create({
      data: { restaurantId: a.restaurant.id, branchId: a.branch.id, name: "3", sortOrder: 2, isActive: false },
    });
    const info = await getBranchQrInfo(adminA, a.branch.id);
    expect(info).toMatchObject({ restaurantSlug: "a-restoran", branchSlug: "merkez", qrOrdering: false });
    expect(info.tables.map((t) => t.name)).toEqual(["1", "2"]);
    // Her masanın kendine özel, 32 karakterlik anahtarı var
    expect(info.tables.every((t) => /^[a-f0-9]{32}$/.test(t.token))).toBe(true);
    expect(new Set(info.tables.map((t) => t.token)).size).toBe(2);
  });

  it("garson ve kasa QR indiremez", async () => {
    await expect(getBranchQrInfo(await ctxFor(a.waiter), a.branch.id)).rejects.toBeInstanceOf(PermissionError);
    await expect(getBranchQrInfo(await ctxFor(a.cashier), a.branch.id)).rejects.toBeInstanceOf(PermissionError);
  });

  it("B restoranının şubesi için A yöneticisi NotFound alır", async () => {
    await expect(getBranchQrInfo(adminA, b.branch.id)).rejects.toBeInstanceOf(NotFoundError);
  });
});

describe("QR çıktıları", () => {
  const url = "https://menuce.example.com/m/a-restoran/merkez";

  it("PNG baskıya uygun boyutta ve geçerli", async () => {
    const png = await renderQrPng(url);
    const meta = await sharp(png).metadata();
    expect(meta).toMatchObject({ format: "png", width: 1200, height: 1200 });
  });

  it("QR verisi tam adresi içerir", () => {
    const qr = QRCode.create(url, { errorCorrectionLevel: "M" });
    const encoded = qr.segments
      .map((s) => Buffer.from((s as unknown as { data: Uint8Array }).data).toString("utf8"))
      .join("");
    expect(encoded).toBe(url);
  });

  it("PDF: her 4 masa bir A4 sayfa, Türkçe karakterli adlar sorunsuz", async () => {
    const { PDFDocument } = await import("pdf-lib");
    const bytes = await renderTableCardsPdf({
      url,
      displayUrl: url.replace("https://", ""),
      restaurantName: "Çiğdem Şiş & Döner İşletmesi",
      branchName: "Üsküdar Ağaçaltı",
      primaryColor: "#0F766E",
      tables: ["1", "2", "3", "4", "B1"].map((name) => ({ name, url: `https://menu.ornek.com/m/a/b/masa/${name}` })),
    });
    expect(Buffer.from(bytes.subarray(0, 5)).toString()).toBe("%PDF-");
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBe(2);
  });

  it("masa yoksa tek sayfa genel kart basılır", async () => {
    const { PDFDocument } = await import("pdf-lib");
    const bytes = await renderTableCardsPdf({
      url,
      displayUrl: url,
      restaurantName: "A",
      branchName: "Merkez",
      primaryColor: "#FFFFFF",
      tables: [],
    });
    expect((await PDFDocument.load(bytes)).getPageCount()).toBe(1);
  });

  it("masa etiketi", () => {
    expect(tableLabel("5")).toBe("Masa 5");
    expect(tableLabel("B1")).toBe("Masa B1");
    expect(tableLabel("Masa 7")).toBe("Masa 7");
  });
});
