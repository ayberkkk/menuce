import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, ArrowRight, Camera, Check, Gift, PencilLine, ShieldCheck, Sparkles, Wand2 } from "lucide-react";
import "@/components/site/site.css";
import { MenuceLogo, SiteBrand } from "@/components/site/brand";
import { Reveal } from "@/components/site/reveal";
import { AiDemo } from "@/components/site/ai-demo";
import { getAuthContext } from "@/server/auth/session";
import { homePathFor } from "@/server/auth/permissions";
import { INSTAGRAM_URL, jsonLd, SITE, siteUrl } from "@/lib/site";

const TITLE = "Yapay zekâ ile menü: fotoğraftan aktarma, açıklama ve çeviri · Menüce";
const DESCRIPTION =
  "Basılı menünüzün fotoğrafından dijital menü, tek tıkla ürün açıklamaları ve 10 dilde menü çevirisi. Menüce'nin yapay zekâ araçları ücretsiz; son söz her zaman sizde.";

export const metadata: Metadata = {
  title: { absolute: TITLE },
  description: DESCRIPTION,
  alternates: { canonical: "/yapay-zeka" },
  openGraph: { type: "website", siteName: SITE.name, locale: SITE.locale, url: "/yapay-zeka", title: TITLE, description: DESCRIPTION },
  twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION },
};

/** Menünün dili, o dilde "menü" kelimesiyle */
const WALL: [string, string, string?][] = [
  ["Türkçe", "Menü"],
  ["English", "Menu"],
  ["العربية", "قائمة الطعام", "rtl"],
  ["Русский", "Меню"],
  ["Deutsch", "Speisekarte"],
  ["Français", "La carte"],
  ["Español", "La carta"],
  ["Italiano", "Il menù"],
  ["فارسی", "منو", "rtl"],
  ["Azərbaycanca", "Menyu"],
  ["中文", "菜单"],
];

const FAQ = [
  {
    q: "Yapay zekâ özellikleri gerçekten ücretsiz mi?",
    a: "Evet. Fotoğraftan menü aktarma, açıklama yazdırma ve çeviri Menüce'nin geri kalanı gibi ücretsizdir; ek paket ya da kredi satın almazsınız. Kötüye kullanımı önlemek için kısa sürede yapılabilecek istek sayısı sınırlıdır.",
  },
  {
    q: "Yapay zekâ menümü kendi kendine değiştirir mi?",
    a: "Hayır. Her öneri önce size gösterilir; düzenleyebilir, bir kısmını seçebilir ya da tamamen vazgeçebilirsiniz. Siz kaydetmeden menünüzde hiçbir şey değişmez.",
  },
  {
    q: "Hangi bilgiler yapay zekâya gönderiliyor?",
    a: "Yalnızca o iş için gereken menü metni ya da yüklediğiniz menü fotoğrafı. Misafirleriniz, siparişleriniz ve hesap bilgileriniz gönderilmez.",
  },
  {
    q: "Fotoğraftan aktarma her menüyü doğru okur mu?",
    a: "Net, iyi ışıklı ve düz çekilmiş fotoğraflarda çok iyi sonuç verir; el yazısı ya da süslü yazılarda hata yapabilir. Bu yüzden aktarılan her satır, menüye eklenmeden önce düzenlenebilir bir liste olarak gösterilir.",
  },
  {
    q: "Misafir menüyü kendi dilinde nasıl görür?",
    a: "Telefonunun dili menünüzde açtığınız diller arasındaysa menü o dilde açılır. Misafir menünün üstündeki dil düğmeleriyle de değiştirebilir. Çevirisi olmayan ürün Türkçe görünür; Arapça ve Farsça sağdan sola gösterilir.",
  },
];

export default async function AiPage() {
  const ctx = await getAuthContext();
  if (ctx) redirect(homePathFor(ctx));
  const url = siteUrl();

  return (
    <main className="lp az">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: jsonLd({
            "@context": "https://schema.org",
            "@graph": [
              {
                "@type": "WebPage",
                "@id": `${url}/yapay-zeka#sayfa`,
                url: `${url}/yapay-zeka`,
                name: TITLE,
                description: DESCRIPTION,
                inLanguage: "tr-TR",
                isPartOf: { "@id": `${url}/#website` },
              },
              {
                "@type": "FAQPage",
                "@id": `${url}/yapay-zeka#sss`,
                mainEntity: FAQ.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
              },
            ],
          }),
        }}
      />
      <Reveal />

      <div className="lp-nav-wrap">
        <nav className="lp-nav az-nav" aria-label="Ana menü">
          <SiteBrand />
          <div className="lp-links">
            <a href="#demo">Canlı örnek</a>
            <a href="#nasil">Nasıl çalışır</a>
            <a href="#diller">Diller</a>
            <a href="#sss">SSS</a>
            <Link href="/">Ana sayfa</Link>
          </div>
          <div className="lp-nav-end">
            <Link className="lp-btn ghost sm lp-login" href="/giris">
              Giriş yap
            </Link>
            <Link className="lp-btn az-btn sm" href="/kayit">
              Ücretsiz başla
            </Link>
          </div>
        </nav>
      </div>

      {/* Hero */}
      <section className="az-hero">
        <div className="az-aurora" aria-hidden />
        <div className="az-grid-bg" aria-hidden />
        <Link href="/" className="az-back">
          <ArrowLeft size={14} aria-hidden /> Menüce
        </Link>
        <span className="az-pill">
          <Sparkles size={13} aria-hidden /> Menüce yapay zekâ
        </span>
        <h1>
          Menünüzü yapay zekâ hazırlasın,
          <br />
          <span className="az-grad">son sözü siz söyleyin.</span>
        </h1>
        <p>
          Kâğıt menünün fotoğrafından dijital menü. Boş kalan ürün açıklamaları. On dilde menü. Eskiden bir hafta sonu
          süren işler artık birkaç dakika sürüyor ve hepsi ücretsiz.
        </p>
        <div className="lp-actions">
          <Link className="lp-btn az-btn" href="/kayit">
            Ücretsiz deneyin <ArrowRight size={14} aria-hidden />
          </Link>
          <a className="lp-btn az-ghost" href="#demo">
            Canlı örneği izleyin
          </a>
        </div>
        <ul className="az-hero-facts" aria-label="Öne çıkanlar">
          <li>
            <Camera size={15} aria-hidden /> 1 fotoğraf, bütün menü
          </li>
          <li>
            <Wand2 size={15} aria-hidden /> Tek tıkla açıklama
          </li>
          <li>
            <Sparkles size={15} aria-hidden /> 10 dil
          </li>
          <li>
            <Gift size={15} aria-hidden /> 0 ₺
          </li>
        </ul>
      </section>

      {/* Canlı örnek */}
      <section className="lp-sec az-sec" id="demo">
        <div className="az-head" data-reveal>
          <span className="az-n">01 · Canlı örnek</span>
          <h2>
            Üç iş, üç tık. <span className="az-dim">İzleyin.</span>
          </h2>
          <p>Aşağıdaki örnekler paneldeki gerçek akışın birebir kopyası. Sekmeler arasında geçin ya da baştan oynatın.</p>
        </div>
        <AiDemo />
      </section>

      {/* Nasıl çalışır */}
      <section className="lp-sec az-sec" id="nasil">
        <div className="az-head" data-reveal>
          <span className="az-n">02 · Nasıl çalışır</span>
          <h2>
            Yapay zekâ önerir, <span className="az-dim">siz karar verirsiniz.</span>
          </h2>
        </div>
        <ol className="az-steps">
          {[
            [Sparkles, "Öneri alın", "Menü düzenleme ekranındaki düğmeye basın: fotoğraf yükleyin, eksik açıklamaları ya da bir dili seçin."],
            [PencilLine, "Okuyup düzeltin", "Öneriler düzenlenebilir bir liste olarak gelir. İstemediğinizi çıkarın, kelimesini değiştirin."],
            [Check, "Kaydedin", "Onayladığınız her şey anında QR menünüze yansır. QR kodları yeniden bastırmanız gerekmez."],
          ].map(([Icon, title, text], i) => {
            const I = Icon as typeof Sparkles;
            return (
              <li key={title as string} className="az-step" data-reveal style={{ ["--d" as string]: `${i * 90}ms` }}>
                <span className="az-step-ico">
                  <I size={18} aria-hidden />
                </span>
                <span className="az-step-n">0{i + 1}</span>
                <h3>{title as string}</h3>
                <p>{text as string}</p>
              </li>
            );
          })}
        </ol>
      </section>

      {/* Diller */}
      <section className="lp-sec az-sec" id="diller">
        <div className="az-head" data-reveal>
          <span className="az-n">03 · Diller</span>
          <h2>
            Turist menüyü <span className="az-dim">kendi dilinde okusun.</span>
          </h2>
          <p>Misafirin telefonu hangi dildeyse menü o dilde açılır. Türkçe her zaman vardır; diğerlerini siz seçersiniz.</p>
        </div>
        <ul className="az-wall" data-reveal>
          {WALL.map(([name, word, dir], i) => (
            <li key={name} style={{ ["--i" as string]: i }}>
              <strong dir={dir === "rtl" ? "rtl" : undefined}>{word}</strong>
              <span>{name}</span>
            </li>
          ))}
        </ul>
      </section>

      {/* Güven */}
      <section className="lp-sec az-sec">
        <ul className="az-trust" data-reveal>
          <li>
            <Gift size={20} aria-hidden />
            <h3>Ücretsiz</h3>
            <p>Ek paket, kredi ya da deneme süresi yok. Menüce&apos;nin geri kalanı gibi ücretsiz.</p>
          </li>
          <li>
            <PencilLine size={20} aria-hidden />
            <h3>Son söz sizde</h3>
            <p>Hiçbir öneri siz onaylamadan menüye girmez. Her satırı düzenleyebilir ya da silebilirsiniz.</p>
          </li>
          <li>
            <ShieldCheck size={20} aria-hidden />
            <h3>Yalnızca menü metni</h3>
            <p>Yapay zekâya sadece menü metni ya da menü fotoğrafı gider. Misafir ve sipariş verisi gönderilmez.</p>
          </li>
        </ul>
      </section>

      {/* SSS */}
      <section className="lp-sec az-sec" id="sss">
        <div className="az-head" data-reveal>
          <span className="az-n">04 · Sık sorulanlar</span>
          <h2>Merak edilenler</h2>
        </div>
        <div className="lp-faq az-faq" data-reveal>
          {FAQ.map((f) => (
            <details key={f.q}>
              <summary>
                {f.q}
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
                  <path d="M12 5v14M5 12h14" />
                </svg>
              </summary>
              <p>{f.a}</p>
            </details>
          ))}
        </div>
      </section>

      {/* CTA */}
      <section className="az-cta" data-reveal>
        <h2>
          Menünüzü bu akşam <span className="az-grad">yapay zekâyla</span> kurun.
        </h2>
        <p>Hesap açın, menünüzün fotoğrafını yükleyin. Gerisi birkaç dakika.</p>
        <div className="lp-actions">
          <Link className="lp-btn az-btn" href="/kayit">
            Ücretsiz başlayın <ArrowRight size={14} aria-hidden />
          </Link>
          <Link className="lp-btn az-ghost" href="/">
            Menüce&apos;yi tanıyın
          </Link>
        </div>
      </section>

      <footer className="lp-footer az-footer">
        <div className="lp-foot-grid">
          <div>
            <SiteBrand />
            <p>Menün cebinde. Restoranlar için QR menü, masadan sipariş, garson, mutfak, kasa ve rapor sistemi.</p>
          </div>
          <nav aria-label="Ürün">
            <p className="lp-foot-h">Ürün</p>
            <Link href="/">Ana sayfa</Link>
            <Link href="/#ozellikler">Özellikler</Link>
            <Link href="/yapay-zeka">Yapay zekâ</Link>
            <Link href="/#fiyat">Ücretsiz</Link>
            <Link href="/#iletisim">İletişim</Link>
          </nav>
          <nav aria-label="Hesap">
            <p className="lp-foot-h">Hesap</p>
            <Link href="/giris">Giriş yap</Link>
            <Link href="/kayit">Hesap oluştur</Link>
          </nav>
          <nav aria-label="Sosyal medya">
            <p className="lp-foot-h">Takip edin</p>
            <a href={INSTAGRAM_URL} target="_blank" rel="noopener noreferrer">
              Instagram · @{SITE.instagram}
            </a>
          </nav>
        </div>
        <div className="lp-foot-bar">
          <span>© 2026 ayberkk · Tüm hakları saklıdır. Menüce adı ve logosu izinsiz kullanılamaz.</span>
          <span>Türkçe · ₺ · Europe/Istanbul</span>
        </div>
        <div className="lp-wordmark" aria-hidden>
          <MenuceLogo />
        </div>
      </footer>
    </main>
  );
}
