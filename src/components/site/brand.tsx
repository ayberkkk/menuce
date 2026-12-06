import Link from "next/link";

/** Menüce turuncusu; logoda yalnızca M bu renkte. */
export const MENUCE_ORANGE = "#ff5a1f";

const M_PATH = "M7.5 60V20.5A13 13 0 0 1 33.5 20.5V27.5A15 15 0 0 0 63.5 27.5V20.5A13 13 0 0 1 89.5 20.5V60";

/** Tek başına turuncu M (ikon, dar alanlar). */
export function MenuceMark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 -18.5 97 97" aria-hidden>
      <path d={M_PATH} fill="none" stroke={MENUCE_ORANGE} strokeWidth="15" />
    </svg>
  );
}

/** Tam logo: turuncu M + "enüce". Harf rengi currentColor, yani bulunduğu yerin yazı rengini alır. */
export function MenuceLogo({ height = 22, className }: { height?: number; className?: string }) {
  return (
    <svg height={height} viewBox="0 -24 432 84" className={className} role="img" aria-label="Menüce">
      <path d={M_PATH} fill="none" stroke={MENUCE_ORANGE} strokeWidth="15" />
      <path d="M158.5 30A22.5 22.5 0 1 0 150.46 47.24M182.5 60V0M182.5 28.75A21.25 21.25 0 0 1 225 28.75V60M249 0V31.25A21.25 21.25 0 0 0 291.5 31.25V0M354.72 14.94A22.5 22.5 0 1 0 354.72 45.06M424.5 30A22.5 22.5 0 1 0 416.46 47.24" fill="none" stroke="currentColor" strokeWidth="15" />
      <rect x="241.5" y="-24" width="15" height="15" fill="currentColor" />
      <rect x="284" y="-24" width="15" height="15" fill="currentColor" />
      <path d="M113.5 22.5H158.5V29H166V37.5H113.5ZM379.5 22.5H424.5V29H432V37.5H379.5Z" fill="currentColor" />
    </svg>
  );
}

export function SiteBrand() {
  return (
    <Link className="lp-brand" href="/" aria-label="Menüce ana sayfa">
      <MenuceLogo />
    </Link>
  );
}
