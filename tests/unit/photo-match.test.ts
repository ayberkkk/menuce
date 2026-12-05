import { describe, expect, it } from "vitest";
import { matchFiles, normalizeName } from "@/lib/photo-match";

const items = [
  { id: "1", name: "Adana Kebap" },
  { id: "2", name: "Urfa Kebap" },
  { id: "3", name: "Kebap" },
  { id: "4", name: "Künefe" },
  { id: "5", name: "Sütlaç" },
  { id: "6", name: "Izgara Köfte" },
];

describe("fotoğraf adı eşleştirme", () => {
  it("adları sadeleştirir", () => {
    expect(normalizeName("Adana_Kebap (2).JPG")).toBe("adana kebap");
    expect(normalizeName("01 künefe.webp")).toBe("kunefe");
    expect(normalizeName("SÜTLAÇ.png")).toBe("sutlac");
    expect(normalizeName("ızgara-köfte.jpeg")).toBe("izgara kofte");
  });

  it("birebir ve kısmi eşleşmeler; en uzun ad önce", () => {
    const res = matchFiles(["adana-kebap.jpg", "kunefe.png", "IMG_2041 sutlac.jpg", "izgara kofte porsiyon.jpg", "kebap.jpg"], items);
    expect(res.map((r) => r?.id ?? null)).toEqual(["1", "4", "5", "6", "3"]);
  });

  it("eşleşmeyen ve aynı ürüne düşen ikinci dosya boş kalır", () => {
    const res = matchFiles(["IMG_0001.jpg", "kunefe.jpg", "kunefe (2).jpg"], items);
    expect(res.map((r) => r?.id ?? null)).toEqual([null, "4", null]);
  });

  it("kısa parçalar yanlış eşleşmez", () => {
    expect(matchFiles(["ke.jpg", "a.jpg"], items)).toEqual([null, null]);
  });
});
