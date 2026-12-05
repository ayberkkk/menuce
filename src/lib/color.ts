/** "#RRGGBB" → [r, g, b] (0-255). Geçersizse null. */
export function parseHex(hex: string): [number, number, number] | null {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function channel(c: number) {
  const s = c / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

/** WCAG göreli parlaklık (0 = siyah, 1 = beyaz). */
export function luminance(hex: string): number {
  const rgb = parseHex(hex);
  if (!rgb) return 0;
  return 0.2126 * channel(rgb[0]) + 0.7152 * channel(rgb[1]) + 0.0722 * channel(rgb[2]);
}

/** Verilen arka plan üzerinde daha okunaklı olan yazı rengi. */
export function readableTextColor(background: string): "#FFFFFF" | "#111111" {
  const l = luminance(background);
  const contrastWhite = 1.05 / (l + 0.05);
  const contrastDark = (l + 0.05) / (luminance("#111111") + 0.05);
  return contrastWhite >= contrastDark ? "#FFFFFF" : "#111111";
}
