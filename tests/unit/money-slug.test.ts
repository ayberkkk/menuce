import { describe, expect, it } from "vitest";
import { applyBasisPoints, formatKurus, kurusToInput, parseLiraToKurus } from "@/lib/money";
import { slugify } from "@/lib/slug";

describe("parseLiraToKurus", () => {
  it.each([
    ["125", 12500],
    ["125,5", 12550],
    ["125,50", 12550],
    ["125.50", 12550],
    ["125.5", 12550],
    ["1.250", 125000],
    ["1.250,50", 125050],
    ["1,250.50", 125050],
    ["1.250.000,99", 125000099],
    ["₺ 1.250,50", 125050],
    ["45 TL", 4500],
    ["0", 0],
    ["0,05", 5],
  ])("%s → %i", (input, expected) => {
    expect(parseLiraToKurus(input)).toBe(expected);
  });

  it.each(["", "abc", "-5", "1,2,3", "12,345", "1.25.0", "12,5.0", "1,234,5", "12,555", "1.2345"])(
    "%s geçersiz",
    (input) => {
      expect(parseLiraToKurus(input)).toBeNull();
    },
  );
});

describe("biçimlendirme", () => {
  it("formatKurus Türk lirası biçiminde", () => {
    expect(formatKurus(125050).replace(/\s/g, " ")).toBe("₺1.250,50");
    expect(formatKurus(5)).toContain("0,05");
  });

  it("kurusToInput ↔ parseLiraToKurus gidiş-dönüş", () => {
    for (const k of [0, 5, 50, 12550, 125000, 99999999]) {
      expect(parseLiraToKurus(kurusToInput(k))).toBe(k);
    }
  });

  it("baz puan yuvarlaması yarım yukarı", () => {
    expect(applyBasisPoints(12345, 1000)).toBe(1235); // 1234,5 → 1235
    expect(applyBasisPoints(12344, 1000)).toBe(1234); // 1234,4 → 1234
    expect(applyBasisPoints(10000, 10000)).toBe(10000);
  });
});

describe("slugify", () => {
  it.each([
    ["Örnek Kebap", "ornek-kebap"],
    ["Kadıköy Şubesi", "kadikoy-subesi"],
    ["  İSTANBUL / Beşiktaş!! ", "istanbul-besiktas"],
    ["Çiğ Köfte & Dürüm", "cig-kofte-durum"],
    ["---", ""],
  ])("%s → %s", (input, expected) => {
    expect(slugify(input)).toBe(expected);
  });
});
