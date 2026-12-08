import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  ArrowDown,
  ArrowRight,
  BarChart3,
  Building2,
  Check,
  ConciergeBell,
  FileWarning,
  Plus,
  QrCode,
  ReceiptText,
  Languages,
  Megaphone,
  ShieldCheck,
  Sparkles,
  Split,
  Wallet,
} from "lucide-react";
import "@/components/site/site.css";
import { MenuceLogo, SiteBrand } from "@/components/site/brand";
import { AiShowcase } from "@/components/site/ai-showcase";
import { Reveal } from "@/components/site/reveal";
import { ContactForm } from "@/components/site/contact-form";
import { getAuthContext } from "@/server/auth/session";
import { homePathFor } from "@/server/auth/permissions";
import { INSTAGRAM_URL, jsonLd, SITE, siteUrl } from "@/lib/site";

export const metadata: Metadata = {
  title: { absolute: SITE.title },
  description: SITE.description,
  keywords: [...SITE.keywords],
  alternates: { canonical: "/" },
  robots: { index: true, follow: true, googleBot: { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1 } },
  // Sayfa düzeyindeki openGraph/twitter kök düzendekini tamamen ezer: ortak alanlar burada da yazılır
  openGraph: { type: "website", siteName: SITE.name, locale: SITE.locale, url: "/", title: SITE.title, description: SITE.description },
  twitter: { card: "summary_large_image", title: SITE.title, description: SITE.description },
};

/** Arama motorları için yapısal veri: kurum, site, yazılım ürünü (ücretsiz) ve SSS. */
function structuredData() {
  const url = siteUrl();
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": `${url}/#organization`,
        name: SITE.name,
        url,
        logo: `${url}/icon.svg`,
        slogan: SITE.slogan,
        sameAs: [INSTAGRAM_URL],
      },
      {
        "@type": "WebSite",
        "@id": `${url}/#website`,
        url,
        name: SITE.name,
        inLanguage: "tr-TR",
        publisher: { "@id": `${url}/#organization` },
      },
      {
        "@type": "SoftwareApplication",
        "@id": `${url}/#software`,
        name: SITE.name,
        url,
        description: SITE.description,
        applicationCategory: "BusinessApplication",
        applicationSubCategory: "Restoran yönetimi, QR menü",
        operatingSystem: "Web, iOS, Android",
        inLanguage: "tr-TR",
        featureList: FEATURES.map((f) => f.title),
        offers: {
          "@type": "Offer",
          price: "0",
          priceCurrency: "TRY",
          url: `${url}/kayit`,
          availability: "https://schema.org/InStock",
          description: "Tamamen ücretsiz. Şube sınırı yok.",
        },
        publisher: { "@id": `${url}/#organization` },
      },
      {
        "@type": "FAQPage",
        "@id": `${url}/#faq`,
        mainEntity: FAQ.map((f) => ({
          "@type": "Question",
          name: f.q,
          acceptedAnswer: { "@type": "Answer", text: f.a },
        })),
      },
    ],
  };
}

const FEATURES = [
  {
    icon: QrCode,
    title: "QR menü",
    text: "Restoranınızın renkleriyle, telefona göre tasarlanmış menü. Uygulama indirmek gerekmez.",
    tags: ["Arama", "Alerjen", "Tükendi etiketi", "Fotoğraf", "Çok dilli"],
  },
  {
    icon: ConciergeBell,
    title: "Garson ekranı",
    text: "Masa planında boş, dolu ve hesap isteyen masalar bir bakışta. Notlu sipariş; bağlantı kopsa da aynı sipariş iki kez gitmez.",
    tags: ["Masa planı", "Not", "Stok durumu"],
  },
  {
    icon: Wallet,
    title: "Kasa ekranı",
    text: "Açık hesaplar canlı güncellenir, yeni sipariş ve hesap isteği sesli uyarır. Nakit, kart, parçalı ödeme ve para üstü.",
    tags: ["Canlı", "Parçalı ödeme", "İndirim", "İade"],
  },
  {
    icon: Building2,
    title: "Çok şube",
    text: "Menüyü şubeler arasında paylaşın ya da şubeye özel yapın. Masa, personel ve ürün stok durumu şube bazında.",
    tags: ["Ortak menü", "Şubeye özel", "Personel"],
  },
  {
    icon: BarChart3,
    title: "Raporlar",
    text: "Günlük ciro, ödeme yöntemleri, saatlik yoğunluk, en çok satanlar ve personel bazında satış. Her tablo CSV iner.",
    tags: ["Ciro", "Saatlik", "CSV"],
  },
  {
    icon: ShieldCheck,
    title: "Yetki ve denetim",
    text: "Yönetici, garson ve kasa ayrı yetkilerle çalışır. Her iptal, indirim ve iade kim yaptı, ne zaman, neden diye kaydedilir.",
    tags: ["Roller", "Denetim kaydı"],
  },
  {
    icon: Sparkles,
    title: "Yapay zekâ ile menü",
    text: "Basılı menünüzün fotoğrafını yükleyin, ürünler ve fiyatlar menüye aktarılsın. Eksik açıklamaları yazdırın, menüyü çevirtin. Kaydetmeden önce her öneriyi siz düzenlersiniz.",
    tags: ["Fotoğraftan aktarım", "Açıklama", "Çeviri"],
  },
  {
    icon: Languages,
    title: "Çok dilli menü",
    text: "Turist menüyü kendi dilinde okur; telefonunun dili menüde varsa kendiliğinden açılır. İngilizce, Arapça, Rusça, Almanca ve daha fazlası.",
    tags: ["10 dil", "Otomatik dil", "Sağdan sola"],
  },
  {
    icon: Megaphone,
    title: "Fırsat ve tanıtım",
    text: "Happy hour gibi saatli fırsatlar, Google yorum ve paket servis bağlantıları, menünüzün kaç kez açıldığı ve yazdırılabilir PDF menü.",
    tags: ["Saatli fırsat", "Google yorum", "Ziyaret sayısı", "PDF menü"],
  },
];

const FAQ = [
  {
    q: "Müşterilerin uygulama indirmesi gerekiyor mu?",
    a: "Hayır. Müşteri telefonunun kamerasıyla masadaki QR kodu okutur, menü tarayıcıda açılır.",
  },
  {
    q: "Menüyü değiştirince QR kodları yeniden bastırmam gerekir mi?",
    a: "Hayır. QR kod şubenin menü adresini gösterir; fiyat, ürün ya da stok değişince menü anında güncellenir.",
  },
  {
    q: "Müşteri QR menüden sipariş verebiliyor mu?",
    a: "Şu an QR menü görüntüleme içindir. Siparişi garson, tablet ya da telefondaki garson ekranından alır ve kasaya gönderir.",
  },
  {
    q: "Birden fazla şubem var. Hepsini tek hesapla yönetebilir miyim?",
    a: "Evet, ve şube sayısında sınır yok. Şubeleri, masaları ve personeli tek panelden yönetirsiniz. Menüyü şubeler arasında paylaşabilir ya da şubeye özel yapabilirsiniz; raporları tek şube veya tüm şubeler için görürsünüz.",
  },
  {
    q: "Verilerim diğer restoranlardan ayrı mı?",
    a: "Evet. Her restoranın verisi veritabanı düzeyinde ayrılmıştır; bir restoranın hesabı başka bir restoranın menüsünü, siparişini ya da raporunu göremez.",
  },
  {
    q: "Menüm yabancı dilde de görünebilir mi?",
    a: "Evet. Panelden İngilizce, Arapça, Rusça, Almanca gibi dilleri açarsınız; çevirileri yapay zekâya yaptırıp düzeltebilir ya da kendiniz yazabilirsiniz. Misafir menünün üstünden dilini seçer.",
  },
  {
    q: "Yapay zekâ özellikleri ücretli mi?",
    a: "Hayır. Fotoğraftan menü aktarma, açıklama yazdırma ve çeviri de ücretsizdir. Yapay zekânın önerisi kaydedilmeden önce size gösterilir; son söz her zaman sizde.",
  },
  {
    q: "Ne kadar ödeyeceğim?",
    a: "Hiçbir şey. Menüce tamamen ücretsiz; deneme süresi yok, kredi kartı istenmez. Şube, masa ve personel sayısında da sınır yok.",
  },
];

/** Ücretsiz bölümündeki adisyon: her özellik 0,00 ₺. */
const FREE_LINES: [string, string?][] = [
  ["QR menü"],
  ["Masadan sipariş"],
  ["Garson, kasa ve mutfak ekranları"],
  ["Raporlar ve denetim kaydı"],
  ["Yapay zekâ ile menü ve çeviri"],
  ["Şubeler", "sınırsız"],
  ["Masa, QR kod ve personel", "sınırsız"],
];

export default async function HomePage() {
  // Oturum açık kullanıcı doğrudan kendi ekranına gider
  const ctx = await getAuthContext();
  if (ctx) redirect(homePathFor(ctx));

  return (
    <main className="lp">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(structuredData()) }} />
      <Reveal />

      <div className="lp-nav-wrap">
        <nav className="lp-nav" aria-label="Ana menü">
          <SiteBrand />
          <div className="lp-links">
            <a href="#ozellikler">Özellikler</a>
            <Link href="/yapay-zeka">Yapay zekâ</Link>
            <a href="#nasil">Nasıl çalışır</a>
            <a href="#ekranlar">Ekranlar</a>
            <a href="#fiyat">Ücretsiz</a>
            <a href="#sss">SSS</a>
            <a href="#iletisim">İletişim</a>
          </div>
          <div className="lp-nav-end">
            <Link className="lp-btn ghost sm lp-login" href="/giris">
              Giriş yap
            </Link>
            <Link className="lp-btn solid sm" href="/kayit">
              Ücretsiz başla
            </Link>
          </div>
        </nav>
      </div>

      {/* Hero */}
      <section className="lp-hero" id="top">
        <div className="lp-hero-copy">
          <span className="lp-pill">
            <b>Yeni</b> Restoranlar için QR menü ve sipariş sistemi
          </span>
          <h1>
            Menünüz cepte, <span className="dim">siparişler kasada.</span>
          </h1>
          <p>
            Müşteri masadaki QR kodu okutup güncel menüyü görür. Garson siparişi gönderir, kasa anında görür ve hesabı
            nakit ya da kartla kapatır. Bütün şubeleriniz tek panelde.
          </p>
          <div className="lp-actions">
            <Link className="lp-btn solid" href="/kayit">
              Ücretsiz başlayın <ArrowRight size={14} aria-hidden />
            </Link>
            <a className="lp-btn" href="#nasil">
              <ArrowDown size={14} aria-hidden /> Nasıl çalışır
            </a>
          </div>
          <div className="lp-proof">
            <span className="lp-faces" aria-hidden>
              {[QrCode, ConciergeBell, Wallet, BarChart3].map((I, i) => (
                <i key={i}>
                  <I size={14} />
                </i>
              ))}
            </span>
            <span>
              QR menü, garson, kasa ve raporlar: <b>tek sistemde</b>
            </span>
          </div>
        </div>
        <HeroMock />
      </section>

      {/* 01 Sorun */}
      <section className="lp-sec" id="neden">
        <Head n="01" title={<>Kâğıt menü ve adisyon <span className="dim">işi yavaşlatır.</span></>} />
        <div className="lp-grid">
          {[
            {
              icon: FileWarning,
              title: "Fiyat değişti, menüler eskidi",
              text: "Basılı menüyü her değişiklikte yeniden bastırmak yerine panelden değiştirin; QR menü aynı anda güncellenir.",
            },
            {
              icon: ReceiptText,
              title: "Adisyon kayboldu, hesap tutmadı",
              text: "Her sipariş gönderen kişi ve saatiyle kaydedilir. İptal ve indirim gerekçe yazılmadan yapılamaz.",
            },
            {
              icon: Split,
              title: "Şubeler birbirinden habersiz",
              text: "Menüyü paylaşın, stoğu şube bazında yönetin, bütün şubelerin cirosunu tek ekranda görün.",
            },
          ].map((c, i) => (
            <article key={c.title} className="lp-card" data-reveal style={{ ["--d" as string]: `${i * 80}ms` }}>
              <div className="lp-card-top">
                <span className="lp-ico">
                  <c.icon size={20} aria-hidden />
                </span>
              </div>
              <h3>{c.title}</h3>
              <p>{c.text}</p>
            </article>
          ))}
        </div>
      </section>

      {/* 02 Nasıl çalışır */}
      <section className="lp-sec" id="nasil">
        <Head
          n="02"
          title={<>Üç adımda <span className="dim">hazır.</span></>}
          lead="Kurulum için teknik bilgi gerekmez. Tablet, telefon ya da bilgisayar tarayıcısı yeterli."
        />
        <div className="lp-steps">
          <article className="lp-step" data-reveal>
            <span className="lp-step-n">1</span>
            <h3>Menünüzü kurun</h3>
            <p>Kategoriler, ürünler, fiyatlar, fotoğraflar ve alerjenler. Aynı menüyü birden çok şubeye bağlayın.</p>
          </article>
          <article className="lp-step" data-reveal style={{ ["--d" as string]: "80ms" }}>
            <span className="lp-step-n">2</span>
            <h3>QR kodları masalara koyun</h3>
            <p>Her şubenin QR kodunu indirin ya da masa adlarıyla hazır A4 kart sayfası basın. Menü değişse de kod aynı kalır.</p>
          </article>
          <article className="lp-step" data-reveal style={{ ["--d" as string]: "160ms" }}>
            <span className="lp-step-n">3</span>
            <h3>Garson gönderir, kasa kapatır</h3>
            <p>Sipariş kasaya canlı düşer. Hesap istendiğinde kasa uyarılır; ödeme alınır, masa boşalır, rapora yazılır.</p>
          </article>
        </div>
      </section>

      {/* 03 Özellikler */}
      <section className="lp-sec" id="ozellikler">
        <Head n="03" title={<>Restoranın her köşesi <span className="dim">aynı sistemde.</span></>} />
        <div className="lp-grid">
          {FEATURES.map((f, i) => (
            <article key={f.title} className="lp-card" data-reveal style={{ ["--d" as string]: `${(i % 3) * 80}ms` }}>
              <div className="lp-card-top">
                <span className="lp-ico">
                  <f.icon size={20} aria-hidden />
                </span>
                <span className="lp-num">0{i + 1}</span>
              </div>
              <h3>{f.title}</h3>
              <p>{f.text}</p>
              <ul>
                {f.tags.map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      </section>

      {/* Yapay zekâ */}
      <AiShowcase />

      {/* 04 Ekranlar */}
      <section className="lp-sec" id="ekranlar">
        <Head
          n="04"
          title={<>Salonda hızlı, <span className="dim">kasada net.</span></>}
          lead="Garson ve kasa ekranları dokunmatik kullanım için tasarlandı; büyük düğmeler, renkle birlikte yazılı durumlar."
        />
        <div className="lp-show">
          <article className="lp-shot" data-reveal aria-label="Garson ekranı örneği">
            <header>
              <h3>Garson · Masalar</h3>
              <small>Örnek görünüm</small>
            </header>
            <div className="sh-floor" aria-hidden>
              {[
                ["1", "Boş"],
                ["2", "₺295", "open"],
                ["3", "Boş"],
                ["4", "₺485", "bill"],
                ["5", "Boş"],
                ["6", "₺1.140", "open"],
                ["7", "₺220", "open"],
                ["B1", "Boş"],
              ].map(([n, t, s]) => (
                <div key={n} className={`sh-t ${s ?? ""}`}>
                  <b>{n}</b>
                  {s ? <strong>{t}</strong> : <span>{t}</span>}
                </div>
              ))}
            </div>
            <ul className="sh-legend" aria-hidden>
              <li>
                <i /> Boş <b>4</b>
              </li>
              <li>
                <i className="open" /> Dolu <b>3</b>
              </li>
              <li>
                <i className="bill" /> Hesap istendi <b>1</b>
              </li>
            </ul>
            <p className="sh-note">Masaya dokunun, ürünleri seçin, &quot;Kasaya gönder&quot;. Hesap isteyen masa turuncuya döner.</p>
          </article>
          <article className="lp-shot" data-reveal style={{ ["--d" as string]: "80ms" }} aria-label="Kasa ekranı örneği">
            <header>
              <h3>Kasa · Masa 4</h3>
              <small>Örnek görünüm</small>
            </header>
            <div aria-hidden>
              <div className="sh-lines">
                <div>
                  <span>
                    <b>2×</b>Adana Kebap
                  </span>
                  <span>₺360,00</span>
                </div>
                <div>
                  <span>
                    <b>1×</b>Ezme
                  </span>
                  <span>₺92,50</span>
                </div>
                <div>
                  <span>
                    <b>3×</b>Ayran
                  </span>
                  <span>₺82,50</span>
                </div>
              </div>
              <div className="sh-due">
                <span>Kalan</span>
                <b>₺485,00</b>
              </div>
              <div className="sh-pay">
                <span className="on">Nakit</span>
                <span>Kart</span>
              </div>
            </div>
          </article>
        </div>
      </section>

      {/* 05 Ücretsiz */}
      <section className="lp-sec" id="fiyat">
        <Head
          n="05"
          title={<>Tamamen ücretsiz, <span className="dim">sürpriz yok.</span></>}
          lead="Deneme süresi yok, ödeme yok. Bütün özellikler, bütün şubeleriniz için ücretsiz."
        />
        <div className="lp-free" data-reveal>
          <div className="lp-free-copy">
            <p>
              Menüce&apos;yi bütün özellikleriyle ücretsiz kullanın. Deneme süresi bitmez, bir gün kilitlenmez, sonradan
              fatura çıkmaz.
            </p>
            <ul>
              <li>
                <Check size={16} aria-hidden /> Kredi kartı istenmez
              </li>
              <li>
                <Check size={16} aria-hidden /> Taahhüt ve sözleşme yok
              </li>
              <li>
                <Check size={16} aria-hidden /> Şube, masa ve personel sınırı yok
              </li>
            </ul>
            <Link className="lp-btn solid" href="/kayit">
              Ücretsiz hesap oluştur <ArrowRight size={14} aria-hidden />
            </Link>
          </div>
          <figure className="lp-receipt" aria-label="Menüce adisyonu: bütün özellikler 0,00 TL, toplam 0,00 TL">
            <div className="lp-receipt-head">
              <MenuceLogo />
              <span>Adisyon</span>
            </div>
            <dl>
              {FREE_LINES.map(([item, note]) => (
                <div key={item}>
                  <dt>
                    {item}
                    {note && <small>{note}</small>}
                  </dt>
                  <dd>0,00 ₺</dd>
                </div>
              ))}
            </dl>
            <div className="lp-receipt-total">
              <span>Toplam</span>
              <strong>0,00 ₺</strong>
            </div>
            <figcaption>Ödenecek tutar yok. Afiyet olsun.</figcaption>
          </figure>
        </div>
      </section>

      {/* 06 SSS */}
      <section className="lp-sec" id="sss">
        <Head n="06" title={<>Sık sorulan <span className="dim">sorular.</span></>} />
        <div className="lp-faq" data-reveal>
          {FAQ.map((f) => (
            <details key={f.q}>
              <summary>
                {f.q}
                <Plus size={18} aria-hidden />
              </summary>
              <p>{f.a}</p>
            </details>
          ))}
        </div>
      </section>

      {/* 07 İletişim */}
      <section className="lp-sec" id="iletisim">
        <Head n="07" title={<>Bize <span className="dim">yazın.</span></>} />
        <div className="lp-contact" data-reveal>
          <div className="lp-contact-side">
            <p>Restoranınıza uygun mu, nasıl kurulur, birden fazla şubeniz mi var? Sorunuzu yazın, e-postanıza yanıt verelim.</p>
            <p>Demo isterseniz telefon numaranızı bırakın, sizi arayalım.</p>
          </div>
          <ContactForm />
        </div>
      </section>

      {/* CTA */}
      <section className="lp-cta" data-reveal>
        <h2>
          Restoranınızı bugün <span className="dim">dijitale taşıyın.</span>
        </h2>
        <p>İlk menünüzü dakikalar içinde kurun. Tamamen ücretsiz, kredi kartı gerekmez.</p>
        <div className="lp-actions">
          <Link className="lp-btn solid" href="/kayit">
            Ücretsiz başlayın <ArrowRight size={14} aria-hidden />
          </Link>
          <Link className="lp-btn" href="/giris">
            Giriş yap
          </Link>
        </div>
      </section>

      <footer className="lp-footer">
        <div className="lp-foot-grid">
          <div>
            <SiteBrand />
            <p>Menün cebinde. Restoranlar için QR menü, masadan sipariş, garson, mutfak, kasa ve rapor sistemi.</p>
          </div>
          <nav aria-label="Ürün">
            <p className="lp-foot-h">Ürün</p>
            <a href="#ozellikler">Özellikler</a>
            <Link href="/yapay-zeka">Yapay zekâ</Link>
            <a href="#nasil">Nasıl çalışır</a>
            <a href="#ekranlar">Ekranlar</a>
            <a href="#fiyat">Ücretsiz</a>
            <a href="#sss">SSS</a>
            <a href="#iletisim">İletişim</a>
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

function Head({ n, title, lead }: { n: string; title: React.ReactNode; lead?: string }) {
  return (
    <div className="lp-head" data-reveal>
      <span className="lp-num">{n}</span>
      <h2>{title}</h2>
      {lead && <p>{lead}</p>}
    </div>
  );
}

/**
 * Hero görseli: QR menü (telefon) + kasa ve rapor kartları. Tamamı örnek veridir.
 * Fotoğraflar Pexels'ten (ücretsiz lisans): public/landing/README.md
 */
function HeroMock() {
  const items = [
    { n: "Adana Kebap", d: "Zırh kıyması, közlenmiş biber ve domates", p: "₺180,00", img: "url(/landing/adana.webp) center/cover, #8c2a12" },
    { n: "Ezme", d: "Domates, biber, nar ekşisi", p: "₺92,50", img: "url(/landing/ezme.webp) center/cover, #a3241a" },
    { n: "Künefe", d: "Hatay peyniri, antep fıstığı", p: "₺140,00", img: "url(/landing/kunefe.webp) center/cover, #b86a12", so: true },
  ];
  return (
    <div className="hm" aria-label="Menüce ekranlarından örnek görünüm" role="img">
      <div className="hm-phone" aria-hidden>
        <div className="hm-screen">
          <div className="hm-head">
            <small>Kadıköy şubesi</small>
            <strong>Örnek Kebap</strong>
            <span className="hm-logo">ÖK</span>
          </div>
          <div className="hm-body">
            <div className="hm-chips">
              <span className="on">Kebaplar</span>
              <span>Başlangıçlar</span>
              <span>Tatlılar</span>
              <span>İçecekler</span>
            </div>
            <p className="hm-cat">Kebaplar</p>
            {items.map((it) => (
              <div key={it.n} className="hm-item">
                <div>
                  <b>{it.n}</b>
                  <p>{it.d}</p>
                  <em>{it.p}</em>
                  {it.so && <span className="so">Tükendi</span>}
                </div>
                <i style={{ ["--img" as string]: it.img }} />
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="hm-card hm-kasa" data-reveal aria-hidden>
        <h4>
          Kasa <span className="hm-live">Canlı</span>
        </h4>
        <div className="hm-table">
          <span>
            <b>Masa 4</b>
            <br />2 gönderim
          </span>
          <span className="tag">Hesap istendi</span>
          <strong>₺485,00</strong>
        </div>
        <div className="hm-table">
          <span>
            <b>Masa 7</b>
            <br />
            şimdi
          </span>
          <span className="tag new">Yeni sipariş</span>
          <strong>₺220,00</strong>
        </div>
      </div>

      <div className="hm-card hm-rapor" data-reveal style={{ ["--d" as string]: "120ms" }} aria-hidden>
        <h4>
          Saatlik yoğunluk <small>BUGÜN</small>
        </h4>
        <div className="hm-bars">
          {[10, 18, 30, 62, 88, 70, 38, 30, 52, 92, 100, 64].map((h, i) => (
            <i key={i} className={h < 35 ? "lo" : ""} style={{ ["--h" as string]: `${h}%` }} />
          ))}
        </div>
        <div className="hm-total">
          Bugünkü ciro <b>₺24.180</b>
        </div>
      </div>
      <span className="hm-label">Örnek görünüm</span>
    </div>
  );
}
