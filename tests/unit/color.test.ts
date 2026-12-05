import { describe, expect, it } from "vitest";
import { parseHex, readableTextColor } from "@/lib/color";

describe("renk yardımcıları", () => {
  it("hex ayrıştırma", () => {
    expect(parseHex("#0F766E")).toEqual([15, 118, 110]);
    expect(parseHex("0f766e")).toEqual([15, 118, 110]);
    expect(parseHex("#fff")).toBeNull();
    expect(parseHex("kırmızı")).toBeNull();
  });

  it("koyu zeminde beyaz, açık zeminde koyu yazı", () => {
    expect(readableTextColor("#0F766E")).toBe("#FFFFFF");
    expect(readableTextColor("#B91C1C")).toBe("#FFFFFF");
    expect(readableTextColor("#F59E0B")).toBe("#111111");
    expect(readableTextColor("#FFFFFF")).toBe("#111111");
  });
});
