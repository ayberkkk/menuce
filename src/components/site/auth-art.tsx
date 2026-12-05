"use client";

import { useEffect, useState } from "react";
import { BarChart3, Building2, Check, ConciergeBell, Pause, Play, QrCode } from "lucide-react";

const STEP_MS = 5000;

/** Sağ panelde dönen avantajlar; her biri Menüce'nin gerçek bir özelliğine dayanır. Rakamlar örnektir. */
const SLIDES = [
  {
    icon: QrCode,
    tab: "QR menü",
    title: "Menü değişir, QR kodu aynı kalır",
    text: "Fiyatı ya da ürünü panelden değiştirin; masadaki QR menü anında güncellenir. Uygulama indirmek gerekmez.",
    visual: (
      <ul className="aa-chips">
        {["Restoran renginiz", "Arama", "Alerjen bilgisi", "Ürün fotoğrafı"].map((t) => (
          <li key={t}>
            <Check size={13} aria-hidden />
            {t}
          </li>
        ))}
        <li className="warn">Tükendi</li>
      </ul>
    ),
  },
  {
    icon: ConciergeBell,
    tab: "Kasa",
    sample: true,
    title: "Garson gönderir, kasa anında görür",
    text: "Sipariş kasaya canlı düşer; hesap isteyen masa öne çıkar, sesli uyarı verilir. Nakit, kart, parçalı ödeme.",
    visual: (
      <ul className="aa-rows">
        <li>
          <b>Masa 4</b>
          <span className="tag bill">Hesap istendi</span>
          <span>₺485,00</span>
        </li>
        <li>
          <b>Masa 7</b>
          <span className="tag">Yeni sipariş</span>
          <span>₺220,00</span>
        </li>
        <li>
          <b>Masa B2</b>
          <span className="tag idle">Açık</span>
          <span>₺1.140,00</span>
        </li>
      </ul>
    ),
  },
  {
    icon: BarChart3,
    tab: "Raporlar",
    sample: true,
    title: "Günün cirosu, en yoğun saat",
    text: "Günlük ciro, ödeme yöntemleri, en çok satanlar ve personel bazında satış. Her tablo CSV olarak iner.",
    visual: (
      <div className="aa-hours">
        {[8, 14, 22, 40, 78, 92, 60, 34, 28, 46, 84, 100, 72, 38].map((h, i) => (
          <i key={i} style={{ ["--h" as string]: `${h}%`, animationDelay: `${i * 30}ms` }} />
        ))}
      </div>
    ),
  },
  {
    icon: Building2,
    tab: "Şubeler",
    sample: true,
    title: "Bütün şubeler tek panelde",
    text: "Menüyü şubeler arasında paylaşın ya da şubeye özel yapın; stok durumu, masalar ve personel şube bazında.",
    visual: (
      <ul className="aa-bars">
        {[
          ["Kadıköy", 88, "₺24.180"],
          ["Beşiktaş", 64, "₺17.560"],
          ["Moda", 41, "₺11.240"],
        ].map(([n, w, v]) => (
          <li key={n as string}>
            <span>{n}</span>
            <i>
              <u style={{ ["--w" as string]: `${w}%` }} />
            </i>
            <small>{v}</small>
          </li>
        ))}
      </ul>
    ),
  },
];

const SIGNALS = ["QR menü", "Masa planı", "Canlı kasa", "Parçalı ödeme", "İndirim ve iade", "Alerjen bilgisi", "Şube stok durumu", "Günlük ciro", "CSV dışa aktarma", "Denetim kaydı"];

export function AuthArt() {
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const [still, setStill] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const on = () => setStill(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);

  const running = !paused && !still;
  useEffect(() => {
    if (!running) return;
    const t = window.setTimeout(() => setI((v) => (v + 1) % SLIDES.length), STEP_MS);
    return () => window.clearTimeout(t);
  }, [i, running]);

  return (
    <div className={`aa${running ? " run" : ""}`}>
      <div className="aa-in">
        <p className="aa-eyebrow">Restoranlar için QR menü ve sipariş sistemi</p>
        <h2>
          Menünüz cepte, <span className="dim">siparişler kasada.</span>
        </h2>

        <div className="aa-stage">
          {SLIDES.map((s, k) => (
            <section key={s.tab} className={`aa-slide${k === i ? " on" : ""}`} aria-hidden={k !== i} aria-label={s.title}>
              <div className="aa-head">
                <span className="lp-ico">
                  <s.icon size={18} aria-hidden />
                </span>
                <span className="aa-n">
                  0{k + 1} / 0{SLIDES.length}
                </span>
              </div>
              <h3>{s.title}</h3>
              <p>{s.text}</p>
              <div className="aa-vis" aria-hidden>
                {s.visual}
              </div>
              {s.sample && <small className="aa-sample">Örnek görünüm</small>}
            </section>
          ))}
        </div>

        <div className="aa-ctl">
          <div className="aa-tabs" role="group" aria-label="Özellikler">
            {SLIDES.map((s, k) => (
              <button
                key={s.tab}
                type="button"
                aria-pressed={k === i}
                className={k === i ? "on" : ""}
                onClick={() => {
                  setI(k);
                  setPaused(true);
                }}
              >
                <span>{s.tab}</span>
                <i key={`${i}-${running}`} />
              </button>
            ))}
          </div>
          {!still && (
            <button
              type="button"
              className="aa-pause"
              aria-pressed={paused}
              aria-label={paused ? "Otomatik geçişi başlat" : "Otomatik geçişi durdur"}
              onClick={() => setPaused((p) => !p)}
            >
              {paused ? <Play size={14} aria-hidden /> : <Pause size={14} aria-hidden />}
            </button>
          )}
        </div>
      </div>

      <div className="aa-marquee" aria-hidden>
        <div>
          {[0, 1].map((r) => (
            <ul key={r}>
              {SIGNALS.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
          ))}
        </div>
      </div>
    </div>
  );
}
