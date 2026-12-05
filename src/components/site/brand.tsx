import Link from "next/link";

export function SiteBrand() {
  return (
    <Link className="lp-brand" href="/" aria-label="Menüce ana sayfa">
      <span aria-hidden>M</span>
      Menüce
    </Link>
  );
}
