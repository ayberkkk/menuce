import { readableTextColor } from "@/lib/color";
import type { PublicMenuAppearance } from "@/server/services/public/menu";

/**
 * QR menünün tema değişkenleri. Hem herkese açık sayfa (:root'a yazılır, alttan açılan ürün paneli
 * de kullanabilsin) hem paneldeki canlı önizleme (sarmalayıcıya satır içi stil) aynı değerleri kullanır.
 */
type Theme = PublicMenuAppearance["menuTheme"];
type Corners = PublicMenuAppearance["menuCorners"];

export const THEMES: Record<Theme, { label: string; bg: string; fg: string; mut: string; line: string; soft: string; card: string; foot: string }> = {
  LIGHT: { label: "Açık", bg: "#ffffff", fg: "#1d2026", mut: "#5d646e", line: "#eceef1", soft: "#f1f2f5", card: "#ffffff", foot: "#f6f7f9" },
  DARK: { label: "Koyu", bg: "#111214", fg: "#f3f4f6", mut: "#a3a9b3", line: "#26282d", soft: "#1e2024", card: "#18191c", foot: "#0b0c0e" },
  WARM: { label: "Sıcak", bg: "#fbf7f0", fg: "#2b2118", mut: "#76675a", line: "#ebe1d1", soft: "#f2e9da", card: "#fffdf9", foot: "#f3eadc" },
};

export const CORNERS: Record<Corners, { label: string; card: string; img: string; pill: string }> = {
  ROUND: { label: "Yuvarlak", card: "22px", img: "16px", pill: "999px" },
  SOFT: { label: "Yumuşak", card: "12px", img: "9px", pill: "10px" },
  SQUARE: { label: "Köşeli", card: "4px", img: "2px", pill: "4px" },
};

const hex = (c: string, fallback: string) => (/^#[0-9a-fA-F]{6}$/.test(c) ? c : fallback);

export function menuVars(a: Pick<PublicMenuAppearance, "primaryColor" | "accentColor" | "menuTheme" | "menuCorners">): Record<string, string> {
  const t = THEMES[a.menuTheme] ?? THEMES.LIGHT;
  const c = CORNERS[a.menuCorners] ?? CORNERS.ROUND;
  const brand = hex(a.primaryColor, "#20242a");
  const accent = hex(a.accentColor, "#7c74ee");
  return {
    "--brand": brand,
    "--brand-fg": readableTextColor(brand),
    "--brand-accent": accent,
    "--accent-soft": `color-mix(in srgb, ${accent} 20%, ${t.bg})`,
    "--accent-ink": `color-mix(in srgb, ${accent} 55%, ${t.fg})`,
    "--m-bg": t.bg,
    "--m-fg": t.fg,
    "--m-mut": t.mut,
    "--m-line": t.line,
    "--m-soft": t.soft,
    "--m-card": t.card,
    "--m-foot": t.foot,
    "--m-r": c.card,
    "--m-r-img": c.img,
    "--m-r-pill": c.pill,
  };
}

/** :root{...} — değerler yukarıda doğrulanmış/sabit olduğu için stil etiketine güvenle yazılır. */
export function menuVarsCss(a: Parameters<typeof menuVars>[0]): string {
  return `:root{${Object.entries(menuVars(a))
    .map(([k, v]) => `${k}:${v}`)
    .join(";")}}`;
}
