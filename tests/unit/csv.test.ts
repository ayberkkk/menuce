import { describe, expect, it } from "vitest";
import { kurusCell, toCsv } from "@/lib/csv";

describe("CSV", () => {
  it("BOM, noktalı virgül ayırıcı ve CRLF ile yazar", () => {
    expect(toCsv([["a", 1], ["b", null]])).toBe("﻿a;1\r\nb;\r\n");
  });

  it("ayırıcı, tırnak ve satır sonu içeren hücreyi tırnaklar", () => {
    expect(toCsv([['Ali "Kasa"; Merkez', "iki\nsatır"]])).toBe('﻿"Ali ""Kasa""; Merkez";"iki\nsatır"\r\n');
  });

  it("formül gibi başlayan metni etkisizleştirir", () => {
    expect(toCsv([["=HYPERLINK(1)", "+90", "-1", "@SUM", "normal"]])).toBe("﻿'=HYPERLINK(1);'+90;'-1;'@SUM;normal\r\n");
  });

  it("kuruşu ondalık virgüllü sayıya çevirir; negatif tutar işaretiyle kalır", () => {
    expect(toCsv([[kurusCell(123450), kurusCell(5), kurusCell(-1250), kurusCell(0)]])).toBe("﻿1234,50;0,05;-12,50;0,00\r\n");
  });
});
