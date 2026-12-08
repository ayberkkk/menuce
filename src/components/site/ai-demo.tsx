"use client";

import { useEffect, useState } from "react";
import { Camera, Check, Languages, RotateCcw, Sparkles, Wand2 } from "lucide-react";

/**
 * Yapay zekâ sayfasındaki canlı örnek. Tamamen önceden yazılmış veridir, hiçbir istek atılmaz.
 * Her sahne zamanlayıcıyla ilerler; sekme değişince ya da "Baştan oynat"ta yeniden kurulur (key).
 * Hareket azaltma açıksa sahne doğrudan son hâliyle gösterilir.
 */

type Tab = "import" | "describe" | "translate";

const TABS: { id: Tab; label: string; short: string; icon: typeof Camera }[] = [
  { id: "import", label: "Fotoğraftan menü", short: "Fotoğraf", icon: Camera },
  { id: "describe", label: "Ürün açıklaması", short: "Açıklama", icon: Wand2 },
  { id: "translate", label: "Menü çevirisi", short: "Çeviri", icon: Languages },
];

function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const t = setTimeout(() => setReduced(mq.matches), 0);
    return () => clearTimeout(t);
  }, []);
  return reduced;
}

export function AiDemo() {
  const [tab, setTab] = useState<Tab>("import");
  const [run, setRun] = useState(0);
  const reduced = useReducedMotion();

  return (
    <div className="azd" data-reveal>
      <div className="azd-bar">
        <div className="azd-tabs" role="tablist" aria-label="Yapay zekâ örnekleri">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              id={`azd-tab-${t.id}`}
              aria-selected={tab === t.id}
              aria-controls="azd-panel"
              onClick={() => {
                setTab(t.id);
                setRun((r) => r + 1);
              }}
            >
              <t.icon size={15} aria-hidden />
              <span className="azd-long">{t.label}</span>
              <span className="azd-short" aria-hidden>
                {t.short}
              </span>
            </button>
          ))}
        </div>
        <button type="button" className="azd-replay" onClick={() => setRun((r) => r + 1)}>
          <RotateCcw size={14} aria-hidden /> Baştan oynat
        </button>
      </div>
      <div className="azd-stage" role="tabpanel" id="azd-panel" aria-labelledby={`azd-tab-${tab}`}>
        {tab === "import" && <ImportScene key={run} reduced={reduced} />}
        {tab === "describe" && <DescribeScene key={run} reduced={reduced} />}
        {tab === "translate" && <TranslateScene key={run} reduced={reduced} />}
      </div>
    </div>
  );
}

/* ───────────── 1. Fotoğraftan menü ───────────── */

const PAPER: [string, [string, string][]][] = [
  ["ÇORBALAR", [["Mercimek", "95"], ["Ezogelin", "95"]]],
  ["IZGARALAR", [["Adana kebap", "360"], ["Urfa kebap", "360"], ["Kuzu şiş", "420"]]],
  ["TATLILAR", [["Künefe", "180"]]],
];
const FOUND = PAPER.flatMap(([cat, rows]) => rows.map(([n, p]) => ({ cat, n, p })));

function ImportScene({ reduced }: { reduced: boolean }) {
  // 0: tarama, 1..n: satırlar, n+1: bitti
  const [step, setStep] = useState(0);
  const done = reduced || step > FOUND.length;
  useEffect(() => {
    if (reduced) return;
    const timers = [setTimeout(() => setStep(1), 1600)];
    for (let i = 2; i <= FOUND.length + 1; i++) timers.push(setTimeout(() => setStep(i), 1600 + (i - 1) * 380));
    return () => timers.forEach(clearTimeout);
  }, [reduced]);
  const shown = reduced ? FOUND.length : Math.min(step, FOUND.length);

  return (
    <div className="azs azs-import">
      <figure className="azs-photo" aria-label="Basılı menü fotoğrafı">
        <div className="azs-paper">
          <p className="azs-paper-title">Lokanta</p>
          {PAPER.map(([cat, rows]) => (
            <div key={cat}>
              <b>{cat}</b>
              {rows.map(([n, p]) => (
                <span key={n}>
                  {n}
                  <i />
                  {p}
                </span>
              ))}
            </div>
          ))}
        </div>
        {!done && <div className="azs-scan" aria-hidden />}
        <figcaption>
          <Camera size={13} aria-hidden /> menu.jpg
        </figcaption>
      </figure>

      <div className="azs-panel">
        <div className="azs-status" aria-live="polite">
          {done ? (
            <>
              <Check size={14} aria-hidden /> {FOUND.length} ürün, 3 kategori bulundu
            </>
          ) : step === 0 ? (
            <>
              <span className="azs-dot" aria-hidden /> Fotoğraf okunuyor…
            </>
          ) : (
            <>
              <span className="azs-dot" aria-hidden /> Ürünler çıkarılıyor…
            </>
          )}
        </div>
        <ul className="azs-rows">
          {FOUND.slice(0, shown).map((r) => (
            <li key={r.n}>
              <span className="azs-check" aria-hidden>
                <Check size={11} />
              </span>
              <span className="azs-cat">{r.cat.toLocaleLowerCase("tr")}</span>
              <span className="azs-name">{r.n}</span>
              <b>₺{r.p},00</b>
            </li>
          ))}
          {Array.from({ length: FOUND.length - shown }, (_, i) => (
            <li key={`s${i}`} className="azs-ghost" aria-hidden />
          ))}
        </ul>
        <div className={`azs-actions ${done ? "on" : ""}`}>
          <span>Satırları düzenleyebilir, istemediğinizi çıkarabilirsiniz.</span>
          <span className="azs-btn">Menüye ekle</span>
        </div>
      </div>
    </div>
  );
}

/* ───────────── 2. Ürün açıklaması ───────────── */

const DESCRIBE = [
  { n: "Adana kebap", p: "₺360,00", d: "Közde pişmiş acılı kıyma; lavaş, sumaklı soğan ve közlenmiş biberle." },
  { n: "Künefe", p: "₺180,00", d: "Hatay peynirli, kadayıflı sıcak tatlı; üzerinde Antep fıstığı." },
  { n: "Ayran", p: "₺45,00", d: "Köpüklü, soğuk yayık ayranı." },
];
const TOTAL = DESCRIBE.reduce((n, x) => n + x.d.length, 0);
/** Her açıklamanın yazılmaya başladığı karakter sırası */
const STARTS = DESCRIBE.map((_, i) => DESCRIBE.slice(0, i).reduce((n, x) => n + x.d.length, 0));

function DescribeScene({ reduced }: { reduced: boolean }) {
  // -1: düğmeye basılmadı; 0..TOTAL: yazılan karakter
  const [chars, setChars] = useState(-1);
  useEffect(() => {
    if (reduced) return;
    let c = -1;
    let iv: ReturnType<typeof setInterval> | undefined;
    const start = setTimeout(() => {
      iv = setInterval(() => {
        c += 2;
        setChars(Math.min(c, TOTAL));
        if (c >= TOTAL && iv) clearInterval(iv);
      }, 24);
    }, 1100);
    return () => {
      clearTimeout(start);
      if (iv) clearInterval(iv);
    };
  }, [reduced]);
  const typed = reduced ? TOTAL : chars;
  const done = typed >= TOTAL;

  return (
    <div className="azs azs-describe">
      <div className="azs-toolbar">
        <span className={`azs-btn ${typed < 0 ? "pulse" : "pressed"}`}>
          <Sparkles size={13} aria-hidden /> Eksik açıklamaları yaz (3)
        </span>
        <span className="azs-hint" aria-live="polite">
          {typed < 0 ? "Açıklaması boş 3 ürün var" : done ? "3 öneri hazır. Düzenleyip kaydedin." : "Yazılıyor…"}
        </span>
      </div>
      <ul className="azs-items">
        {DESCRIBE.map((it, i) => {
          const start = STARTS[i];
          const visible = typed < 0 ? "" : it.d.slice(0, Math.max(0, typed - start));
          const active = typed >= start && typed < start + it.d.length;
          return (
            <li key={it.n}>
              <div className="azs-item-head">
                <strong>{it.n}</strong>
                <span>{it.p}</span>
              </div>
              <div className={`azs-desc ${visible ? "has" : ""} ${active ? "active" : ""}`}>
                {visible || <span className="azs-empty">Açıklama yok</span>}
                {active && <span className="azs-caret" aria-hidden />}
              </div>
            </li>
          );
        })}
      </ul>
      <div className={`azs-actions ${done ? "on" : ""}`}>
        <span>Beğenmediğiniz öneriyi değiştirin ya da boş bırakın.</span>
        <span className="azs-btn">Açıklamaları kaydet</span>
      </div>
    </div>
  );
}

/* ───────────── 3. Menü çevirisi ───────────── */

const LANGS = [
  { code: "EN", label: "English", dir: "ltr" },
  { code: "DE", label: "Deutsch", dir: "ltr" },
  { code: "AR", label: "العربية", dir: "rtl" },
  { code: "RU", label: "Русский", dir: "ltr" },
  { code: "ZH", label: "中文", dir: "ltr" },
] as const;

const TRANSLATE: { tr: string; d: string; t: Record<(typeof LANGS)[number]["code"], [string, string]> }[] = [
  {
    tr: "Mercimek çorbası",
    d: "Tereyağlı, limonla",
    t: {
      EN: ["Red lentil soup", "With butter and lemon"],
      DE: ["Rote Linsensuppe", "Mit Butter und Zitrone"],
      AR: ["شوربة العدس الأحمر", "بالزبدة والليمون"],
      RU: ["Суп из красной чечевицы", "Со сливочным маслом и лимоном"],
      ZH: ["红扁豆汤", "配黄油和柠檬"],
    },
  },
  {
    tr: "Adana kebap",
    d: "Közde acılı kıyma, lavaş",
    t: {
      EN: ["Adana kebab", "Spicy minced meat grilled over charcoal, flatbread"],
      DE: ["Adana-Kebab", "Scharfes Hackfleisch vom Holzkohlegrill, Fladenbrot"],
      AR: ["كباب أضنة", "لحم مفروم حار مشوي على الفحم مع خبز اللواش"],
      RU: ["Адана-кебаб", "Острый фарш на углях, лаваш"],
      ZH: ["阿达纳烤肉", "炭烤香辣肉末，配薄饼"],
    },
  },
  {
    tr: "Künefe",
    d: "Hatay peyniri, Antep fıstığı",
    t: {
      EN: ["Künefe", "Shredded pastry with Hatay cheese and pistachio"],
      DE: ["Künefe", "Engelshaar-Teig mit Hatay-Käse und Pistazien"],
      AR: ["كنافة", "بجبنة هاتاي والفستق الحلبي"],
      RU: ["Кюнефе", "Тесто кадаиф с сыром хатай и фисташками"],
      ZH: ["库纳法", "哈塔伊奶酪丝饼，配开心果"],
    },
  },
];

function TranslateScene({ reduced }: { reduced: boolean }) {
  // -1: henüz çevrilmedi (Türkçe), sonra diller sırayla döner
  const [idx, setIdx] = useState(-1);
  useEffect(() => {
    if (reduced) return;
    let i = -1;
    let iv: ReturnType<typeof setInterval> | undefined;
    const start = setTimeout(() => {
      i = 0;
      setIdx(0);
      iv = setInterval(() => {
        i = (i + 1) % LANGS.length;
        setIdx(i);
      }, 2200);
    }, 1200);
    return () => {
      clearTimeout(start);
      if (iv) clearInterval(iv);
    };
  }, [reduced]);
  const cur = reduced ? 0 : idx;
  const lang = cur >= 0 ? LANGS[cur] : null;

  return (
    <div className="azs azs-translate">
      <div className="azs-phone">
        <div className="azs-phone-top">
          <strong>Lokanta</strong>
          <div className="azs-langs" aria-label="Menü dili">
            <span className={!lang ? "on" : ""}>TR</span>
            {LANGS.map((l, i) => (
              <span key={l.code} className={cur === i ? "on" : ""}>
                {l.code}
              </span>
            ))}
          </div>
        </div>
        <ul key={lang?.code ?? "TR"} className="azs-menu" dir={lang?.dir ?? "ltr"} lang={lang ? lang.code.toLowerCase() : "tr"}>
          {TRANSLATE.map((row, i) => {
            const [n, d] = lang ? row.t[lang.code] : [row.tr, row.d];
            return (
              <li key={row.tr} style={{ ["--i" as string]: i }}>
                <strong>{n}</strong>
                <span>{d}</span>
              </li>
            );
          })}
        </ul>
      </div>
      <div className="azs-side">
        <p className="azs-side-label">Misafirin telefon dili</p>
        <p className="azs-side-lang" aria-live="polite">
          {lang ? lang.label : "Türkçe"}
        </p>
        <p className="azs-side-note">
          Menü kendiliğinden bu dilde açılır. Çeviriler panelde tek tıkla hazırlanır, satır satır düzenlenebilir.
        </p>
      </div>
    </div>
  );
}
