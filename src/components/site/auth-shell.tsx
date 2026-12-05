import Link from "next/link";
import type { ReactNode } from "react";
import "./site.css";
import { SiteBrand } from "./brand";
import { AuthArt } from "./auth-art";

/**
 * Giriş ve kayıt sayfalarının ortak yerleşimi (seorot bölünmüş ekranı): solda kartsız form,
 * sağda ürünü anlatan dönen panel. 960px altında sağ panel gizlenir.
 */
export function AuthShell({ title, lead, below, children }: { title: string; lead?: ReactNode; below?: ReactNode; children: ReactNode }) {
  return (
    <main className="lp af">
      <section className="af-main">
        <header className="af-top">
          <SiteBrand />
          <Link href="/">← Ana sayfa</Link>
        </header>
        <div className="af-col">
          <h1>{title}</h1>
          {lead && <p className="af-lead">{lead}</p>}
          {children}
          {below && <p className="af-below">{below}</p>}
        </div>
        <p className="af-foot">© 2026 Menüce · Menün cebinde.</p>
      </section>
      <aside className="af-art" aria-label="Menüce tanıtımı">
        <AuthArt />
      </aside>
    </main>
  );
}
