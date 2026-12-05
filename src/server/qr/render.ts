import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import QRCode from "qrcode";
import { parseHex, readableTextColor } from "@/lib/color";

/**
 * QR çıktıları. Hata düzeltme seviyesi "M" (%15): masada lekelenen/çizilen kodlar hâlâ okunur,
 * kod da gereksiz yoğunlaşmaz.
 */
const ECL = "M" as const;

/** Baskıya uygun, yüksek çözünürlüklü PNG (sessiz bölge dahil). */
export function renderQrPng(url: string, width = 1200): Promise<Buffer> {
  return QRCode.toBuffer(url, { type: "png", errorCorrectionLevel: ECL, margin: 4, width, color: { dark: "#000000", light: "#FFFFFF" } });
}

export interface TableCardsInput {
  url: string;
  displayUrl: string;
  restaurantName: string;
  branchName: string;
  primaryColor: string;
  /** Her masa için bir kart. Boşsa masa adı olmadan 4 kart basılır. */
  /** Her masa kendi adresini taşır; boşsa 4 adet adsız şube kartı basılır */
  tables: { name: string; url: string }[];
  /** Şubede QR'dan sipariş açık mı (kart yazısı) */
  ordering?: boolean;
}

let fontBytes: Promise<Buffer> | null = null;
function loadFont() {
  // Yol statik: Next standalone çıktısına dosya izlenerek eklenir.
  fontBytes ??= readFile(path.join(process.cwd(), "assets", "fonts", "Geist-Regular.ttf"));
  return fontBytes;
}

const A4 = { w: 595.28, h: 841.89 };
const COLS = 2;
const ROWS = 2;
const CARD = { w: A4.w / COLS, h: A4.h / ROWS };

function hexToRgb(hex: string) {
  const c = parseHex(hex) ?? [0, 0, 0];
  return rgb(c[0] / 255, c[1] / 255, c[2] / 255);
}

export function tableLabel(name: string): string {
  return /^masa\b/i.test(name.trim()) ? name.trim() : `Masa ${name.trim()}`;
}

/** Metni yatayda ortalar; sığmazsa yazı boyutunu küçültür. */
function centered(page: PDFPage, font: PDFFont, text: string, opts: { cx: number; y: number; size: number; maxWidth: number; color: ReturnType<typeof rgb> }) {
  let size = opts.size;
  while (size > 6 && font.widthOfTextAtSize(text, size) > opts.maxWidth) size -= 0.5;
  const width = font.widthOfTextAtSize(text, size);
  page.drawText(text, { x: opts.cx - width / 2, y: opts.y, size, font, color: opts.color });
}

/** QR'ı vektör olarak çizer (her baskı boyutunda keskin). Yatay komşu modüller tek dikdörtgende birleşir. */
function drawQr(page: PDFPage, url: string, x: number, y: number, size: number) {
  const qr = QRCode.create(url, { errorCorrectionLevel: ECL });
  const n = qr.modules.size;
  const cell = size / n;
  const black = rgb(0, 0, 0);
  for (let r = 0; r < n; r++) {
    let c = 0;
    while (c < n) {
      if (!qr.modules.get(r, c)) {
        c++;
        continue;
      }
      const start = c;
      while (c < n && qr.modules.get(r, c)) c++;
      page.drawRectangle({
        x: x + start * cell,
        y: y + size - (r + 1) * cell,
        width: (c - start) * cell,
        height: cell,
        color: black,
      });
    }
  }
}

/** A4 sayfa başına 4 masa kartı (A6), kesim çizgileriyle. */
export async function renderTableCardsPdf(input: TableCardsInput): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const font = await pdf.embedFont(await loadFont(), { subset: true });
  pdf.setTitle(`${input.restaurantName} — ${input.branchName} QR masa kartları`);
  pdf.setCreator("Menüce");
  pdf.setProducer("Menüce");

  const brand = hexToRgb(input.primaryColor);
  const onBrand = hexToRgb(readableTextColor(input.primaryColor));
  const dark = rgb(0.07, 0.07, 0.07);
  const muted = rgb(0.42, 0.42, 0.45);
  const cutLine = rgb(0.78, 0.78, 0.8);

  const cards: { label: string | null; url: string }[] = input.tables.length
    ? input.tables.map((t) => ({ label: tableLabel(t.name), url: t.url }))
    : Array.from({ length: 4 }, () => ({ label: null, url: input.url }));
  const perPage = COLS * ROWS;

  for (let p = 0; p < cards.length; p += perPage) {
    const page = pdf.addPage([A4.w, A4.h]);
    // Kesim çizgileri
    page.drawLine({ start: { x: CARD.w, y: 0 }, end: { x: CARD.w, y: A4.h }, thickness: 0.5, color: cutLine, dashArray: [4, 4] });
    page.drawLine({ start: { x: 0, y: CARD.h }, end: { x: A4.w, y: CARD.h }, thickness: 0.5, color: cutLine, dashArray: [4, 4] });

    cards.slice(p, p + perPage).forEach(({ label, url }, i) => {
      const col = i % COLS;
      const row = Math.floor(i / COLS);
      const x0 = col * CARD.w;
      const top = A4.h - row * CARD.h;
      const cx = x0 + CARD.w / 2;
      const inner = CARD.w - 48;

      // Üst bant: restoran adı, marka renginde
      const band = 56;
      page.drawRectangle({ x: x0 + 18, y: top - 18 - band, width: CARD.w - 36, height: band, color: brand });
      centered(page, font, input.restaurantName, { cx, y: top - 18 - band / 2 - 6, size: 18, maxWidth: inner - 16, color: onBrand });
      centered(page, font, input.branchName, { cx, y: top - 18 - band - 20, size: 11, maxWidth: inner, color: muted });

      let qrTop = top - 18 - band - 36;
      if (label) {
        centered(page, font, label, { cx, y: qrTop - 26, size: 26, maxWidth: inner, color: dark });
        qrTop -= 40;
      }

      const qrSize = 176;
      drawQr(page, url, cx - qrSize / 2, qrTop - qrSize - 6, qrSize);

      const textY = qrTop - qrSize - 30;
      const caption = input.ordering && label ? "Menü ve sipariş için kameranızla okutun" : "Menüyü görmek için kameranızla okutun";
      centered(page, font, caption, { cx, y: textY, size: 11, maxWidth: inner, color: dark });
      centered(page, font, input.displayUrl, { cx, y: textY - 16, size: 8, maxWidth: inner, color: muted });
      centered(page, font, "Menüce · Menün cebinde.", { cx, y: top - CARD.h + 18, size: 7, maxWidth: inner, color: muted });
    });
  }

  return pdf.save();
}
