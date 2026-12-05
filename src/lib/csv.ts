/**
 * Türkçe Excel ile uyumlu CSV: UTF-8 BOM, ";" ayırıcı, CRLF satır sonu, ondalık virgül.
 * Formül enjeksiyonuna karşı "=", "+", "-", "@", sekme veya CR ile başlayan metin hücreleri
 * başına "'" alır (kullanıcı adları, gerekçeler gibi serbest metinler için).
 */
/** `{ raw }`: güvenli sayısal metin (ör. "−12,50"), formül korumasına takılmaz. */
export type CsvCell = string | number | null | undefined | { raw: string };

const DANGEROUS = /^[=+\-@\t\r]/;

function cell(value: CsvCell): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "object") return value.raw;
  let text = typeof value === "number" ? String(value) : value;
  if (typeof value === "string" && DANGEROUS.test(text)) text = `'${text}`;
  return /[";\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function toCsv(rows: CsvCell[][]): string {
  return "﻿" + rows.map((r) => r.map(cell).join(";")).join("\r\n") + "\r\n";
}

/** Kuruşu Excel'in sayı olarak okuyacağı "1234,50" biçimine çevirir (binlik ayırıcı yok). */
export function kurusCell(kurus: number): { raw: string } {
  const sign = kurus < 0 ? "-" : "";
  const abs = Math.abs(kurus);
  return { raw: `${sign}${Math.floor(abs / 100)},${String(abs % 100).padStart(2, "0")}` };
}
