import { Gift, PencilLine, ShieldCheck, Sparkles } from "lucide-react";
import { AiDemo } from "./ai-demo";

/** Menünün dili, o dilde "menü" kelimesiyle (kayan şerit) */
const WORDS: [string, string, boolean?][] = [
  ["Menü", "Türkçe"],
  ["Menu", "English"],
  ["قائمة الطعام", "العربية", true],
  ["Меню", "Русский"],
  ["Speisekarte", "Deutsch"],
  ["La carte", "Français"],
  ["La carta", "Español"],
  ["Il menù", "Italiano"],
  ["منو", "فارسی", true],
  ["Menyu", "Azərbaycanca"],
  ["菜单", "中文"],
];

/**
 * Tanıtım sayfasındaki yapay zekâ bölümü: koyu, kendi havası olan bir bant. İçinde tıklanabilir
 * canlı örnek (önceden yazılmış veri, istek atılmaz), kayan dil şeridi ve güven notları.
 */
export function AiShowcase() {
  return (
    <section className="lp-ai" id="yapay-zeka" aria-labelledby="ai-title">
      <div className="ai-aurora" aria-hidden />
      <div className="ai-gridbg" aria-hidden />

      <div className="ai-top">
        <div className="ai-head" data-reveal>
          <span className="ai-pill">
            <Sparkles size={13} aria-hidden /> Yapay zekâ · ücretsiz
          </span>
          <h2 id="ai-title">
            Menüyü yapay zekâ hazırlar,
            <br />
            <span className="ai-acc">son söz sizde.</span>
          </h2>
        </div>
        <div className="ai-intro" data-reveal style={{ ["--d" as string]: "80ms" }}>
          <p>
            Kâğıt menüyü elle girmek, her ürüne açıklama yazmak, menüyü dört dile çevirmek. Eskiden bir hafta sonu süren
            bu işleri yapay zekâ birkaç dakikada önerir; siz okur, düzeltir ve kaydedersiniz.
          </p>
          <dl className="ai-stats">
            <div>
              <dt>Fotoğraf</dt>
              <dd>1</dd>
              <span>bütün menü için</span>
            </div>
            <div>
              <dt>Dil</dt>
              <dd>10</dd>
              <span>otomatik seçilir</span>
            </div>
            <div>
              <dt>Ücret</dt>
              <dd>0 ₺</dd>
              <span>kredi yok</span>
            </div>
          </dl>
        </div>
      </div>

      <div className="ai-demo-wrap">
        <p className="ai-demo-label" aria-hidden>
          <span className="ai-live" /> Canlı örnek · sekmeleri deneyin
        </p>
        <AiDemo />
      </div>

      <div className="ai-marquee" aria-label="Menünün sunulabildiği diller">
        <ul>
          {[...WORDS, ...WORDS].map(([word, lang, rtl], i) => (
            <li key={i} aria-hidden={i >= WORDS.length || undefined}>
              <strong dir={rtl ? "rtl" : undefined}>{word}</strong>
              <span>{lang}</span>
            </li>
          ))}
        </ul>
      </div>

      <ul className="ai-facts" data-reveal>
        <li>
          <Gift size={18} aria-hidden />
          <span>
            <b>Ücretsiz.</b> Ek paket, kredi ya da deneme süresi yok.
          </span>
        </li>
        <li>
          <PencilLine size={18} aria-hidden />
          <span>
            <b>Son söz sizde.</b> Hiçbir öneri siz onaylamadan menüye girmez.
          </span>
        </li>
        <li>
          <ShieldCheck size={18} aria-hidden />
          <span>
            <b>Yalnızca menü metni gider.</b> Misafir ve sipariş verisi gönderilmez.
          </span>
        </li>
      </ul>
    </section>
  );
}
