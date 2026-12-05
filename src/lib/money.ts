/**
 * Para yardımcıları. Tüm tutarlar kuruş cinsinden tam sayıdır (12550 = ₺125,50).
 * Float yalnızca gösterim için Intl'e verilir; hesaplamada kullanılmaz.
 */

const formatter = new Intl.NumberFormat("tr-TR", {
  style: "currency",
  currency: "TRY",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** 12550 → "₺125,50" */
export function formatKurus(kurus: number): string {
  return formatter.format(kurus / 100);
}

/** 12550 → "125,50" (form alanları için, sembolsüz, binlik ayırıcısız) */
export function kurusToInput(kurus: number): string {
  const sign = kurus < 0 ? "-" : "";
  const abs = Math.abs(kurus);
  return `${sign}${Math.floor(abs / 100)},${String(abs % 100).padStart(2, "0")}`;
}

/**
 * Kullanıcının yazdığı tutarı kuruşa çevirir. Float kullanmaz. Geçersizse null.
 * Kurallar:
 *  - "," ve "." birlikteyse sondaki ondalık, diğeri binlik ayırıcıdır ("1.250,50", "1,250.50")
 *  - yalnızca "," varsa ondalıktır ("125,5")
 *  - yalnızca "." varsa: sonrasında 1-2 hane → ondalık ("125.50"); 3'lü gruplar → binlik ("1.250")
 */
export function parseLiraToKurus(input: string): number | null {
  const s = input.replace(/₺|TL|\s/gi, "");
  if (!/^\d[\d.,]*$/.test(s)) return null;

  const hasComma = s.includes(",");
  const hasDot = s.includes(".");
  let intPart: string;
  let fracPart = "";

  const thousandsOk = (part: string, sep: "." | ",") =>
    !part.includes(sep) || (sep === "." ? /^\d{1,3}(\.\d{3})+$/ : /^\d{1,3}(,\d{3})+$/).test(part);

  if (hasComma && hasDot) {
    const dec = s.lastIndexOf(",") > s.lastIndexOf(".") ? "," : ".";
    const thou = dec === "," ? "." : ",";
    const idx = s.lastIndexOf(dec);
    intPart = s.slice(0, idx);
    fracPart = s.slice(idx + 1);
    if (intPart.includes(dec) || !thousandsOk(intPart, thou)) return null;
    intPart = intPart.split(thou).join("");
  } else if (hasComma) {
    const parts = s.split(",");
    if (parts.length !== 2) return null;
    [intPart, fracPart] = parts;
  } else if (hasDot) {
    const parts = s.split(".");
    if (parts.length === 2 && parts[1].length <= 2) {
      [intPart, fracPart] = parts;
    } else if (thousandsOk(s, ".")) {
      intPart = parts.join("");
    } else {
      return null;
    }
  } else {
    intPart = s;
  }

  if (!/^\d+$/.test(intPart) || !/^\d{0,2}$/.test(fracPart)) return null;
  const total = Number(intPart) * 100 + Number(fracPart.padEnd(2, "0"));
  return Number.isSafeInteger(total) ? total : null;
}

/** Yüzdelik (baz puan: 1000 = %10) uygulama: kuruşa yuvarlar, yarım yukarı. */
export function applyBasisPoints(kurus: number, basisPoints: number): number {
  // tam sayı aritmetiği: (kurus * bp + 5000) / 10000, pozitif değerler için
  return Math.floor((kurus * basisPoints + 5000) / 10000);
}
