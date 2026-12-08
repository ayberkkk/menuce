import Link from "next/link";
import { ArrowRight, Check, Gift, PencilLine, ShieldCheck, Sparkles } from "lucide-react";

/**
 * Tanıtım sayfasındaki yapay zekâ bandı. Üç örnek görünüm (fotoğraftan menü, açıklama, çeviri)
 * tamamen statiktir; yalnızca açıklama satırı CSS ile "yazılıyor" gibi canlanır.
 */
export function AiShowcase() {
  return (
    <section className="lp-sec lp-ai" id="yapay-zeka" aria-labelledby="ai-title">
      <div className="ai-head" data-reveal>
        <span className="ai-pill">
          <Sparkles size={13} aria-hidden /> Yapay zekâ · ücretsiz
        </span>
        <h2 id="ai-title">
          Menünün sıkıcı işleri <span className="ai-dim">artık bir kahve molası sürüyor.</span>
        </h2>
        <p>
          Basılı menüyü elle girmek, her ürüne açıklama yazmak, menüyü dört dile çevirmek. Hepsini yapay zekâ önerir;
          siz okur, düzeltir ve kaydedersiniz.
        </p>
      </div>

      <div className="ai-grid">
        {/* 01 Fotoğraftan menü */}
        <article className="ai-card" data-reveal>
          <header>
            <span className="ai-n">01</span>
            <h3>Fotoğraftan menü</h3>
          </header>
          <div className="ai-vis ai-import" aria-hidden>
            <div className="ai-paper">
              <b>ÇORBALAR</b>
              <span>
                Mercimek<i />95
              </span>
              <span>
                Ezogelin<i />95
              </span>
              <b>IZGARALAR</b>
              <span>
                Adana kebap<i />360
              </span>
              <span>
                Kuzu şiş<i />420
              </span>
            </div>
            <ArrowRight className="ai-arrow" size={18} />
            <ul className="ai-rows">
              {[
                ["Mercimek", "₺95"],
                ["Ezogelin", "₺95"],
                ["Adana kebap", "₺360"],
                ["Kuzu şiş", "₺420"],
              ].map(([n, p]) => (
                <li key={n}>
                  <Check size={12} />
                  <span>{n}</span>
                  <b>{p}</b>
                </li>
              ))}
            </ul>
          </div>
          <p>Kâğıt menünün fotoğrafını çekin. Kategoriler, ürünler ve fiyatlar listelenir; onayladıklarınız menüye eklenir.</p>
        </article>

        {/* 02 Açıklama */}
        <article className="ai-card" data-reveal style={{ ["--d" as string]: "90ms" }}>
          <header>
            <span className="ai-n">02</span>
            <h3>Ürün açıklaması</h3>
          </header>
          <div className="ai-vis ai-write" aria-hidden>
            <div className="ai-item">
              <strong>Adana kebap</strong>
              <span>₺360,00</span>
            </div>
            <div className="ai-field">
              <span className="ai-skel">
                <i />
                <i />
                <i />
              </span>
              <span className="ai-typed">Közde pişmiş acılı kıyma; lavaş, sumaklı soğan ve közlenmiş biberle.</span>
            </div>
            <div className="ai-btns">
              <span className="ai-chip">
                <Sparkles size={12} /> Yapay zekâ ile yaz
              </span>
              <span className="ai-chip ghost">
                <PencilLine size={12} /> Düzenle
              </span>
            </div>
          </div>
          <p>Tek ürüne ya da açıklaması boş olan bütün ürünlere tek tıkla öneri. Abartısız, kısa ve iştah açıcı.</p>
        </article>

        {/* 03 Çeviri */}
        <article className="ai-card" data-reveal style={{ ["--d" as string]: "180ms" }}>
          <header>
            <span className="ai-n">03</span>
            <h3>Menü çevirisi</h3>
          </header>
          <div className="ai-vis ai-langs" aria-hidden>
            <dl>
              <div>
                <dt>TR</dt>
                <dd>Mercimek çorbası</dd>
              </div>
              <div>
                <dt>EN</dt>
                <dd>Red lentil soup</dd>
              </div>
              <div>
                <dt>DE</dt>
                <dd>Rote Linsensuppe</dd>
              </div>
              <div>
                <dt>RU</dt>
                <dd>Суп из красной чечевицы</dd>
              </div>
              <div className="rtl">
                <dt>AR</dt>
                <dd dir="rtl" lang="ar">
                  شوربة العدس الأحمر
                </dd>
              </div>
            </dl>
          </div>
          <p>10 dil. Misafirin telefonu hangi dildeyse menü o dilde açılır; çevirisi olmayan ürün Türkçe kalır.</p>
        </article>
      </div>

      <ul className="ai-facts" data-reveal>
        <li>
          <Gift size={16} aria-hidden />
          <span>
            <b>Ücretsiz.</b> Ek paket ya da kredi yok.
          </span>
        </li>
        <li>
          <PencilLine size={16} aria-hidden />
          <span>
            <b>Son söz sizde.</b> Hiçbir öneri siz onaylamadan menüye girmez.
          </span>
        </li>
        <li>
          <ShieldCheck size={16} aria-hidden />
          <span>
            <b>Yalnızca menü metni gider.</b> Misafir ve sipariş verisi gönderilmez.
          </span>
        </li>
      </ul>

      <div className="ai-more" data-reveal>
        <Link className="lp-btn ai-more-btn" href="/yapay-zeka">
          Canlı örneği izleyin <ArrowRight size={14} aria-hidden />
        </Link>
      </div>
    </section>
  );
}
