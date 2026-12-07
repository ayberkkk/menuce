import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

/** Paylaşım kartı (WhatsApp, X, LinkedIn …): marka, vaat ve "ücretsiz". Türkçe karakterli Geist yazı tipiyle. */
export const alt = "Menüce · Restoranlar için QR menü ve sipariş sistemi";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function Image() {
  const geist = await readFile(join(process.cwd(), "assets/fonts/Geist-Regular.ttf"));
  const chips = ["QR menü", "Masadan sipariş", "Garson", "Mutfak", "Kasa", "Raporlar"];
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "64px 72px",
          background: "radial-gradient(120% 90% at 100% 0%, #7a2a0c 0%, #14161b 55%)",
          color: "#fff",
          fontFamily: "Geist",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
          <div
            style={{
              width: 64,
              height: 64,
              borderRadius: 16,
              background: "#ff5a1f",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 40,
            }}
          >
            M
          </div>
          <div style={{ fontSize: 40, letterSpacing: -1 }}>Menüce</div>
          <div style={{ fontSize: 24, color: "#9aa1ae", marginLeft: 8 }}>Menün cebinde</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          <div style={{ fontSize: 76, lineHeight: 1.05, letterSpacing: -3, display: "flex", flexDirection: "column" }}>
            <span>Menünüz cepte,</span>
            <span style={{ color: "#9aa1ae" }}>siparişler kasada.</span>
          </div>
          <div style={{ fontSize: 28, color: "#c9cdd6" }}>Restoranlar için QR menü ve sipariş sistemi</div>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end" }}>
          <div style={{ display: "flex", gap: 12, flexWrap: "wrap", maxWidth: 760 }}>
            {chips.map((c) => (
              <div key={c} style={{ fontSize: 22, padding: "10px 18px", borderRadius: 999, background: "rgba(255,255,255,.1)" }}>
                {c}
              </div>
            ))}
          </div>
          {/* Tanıtım sayfasındaki adisyonun küçük hali: toplam 0,00 TL (Geist yazı tipinde ₺ yok) */}
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: 6,
              padding: "20px 26px",
              background: "#fff",
              color: "#14161b",
              borderRadius: 6,
              transform: "rotate(-3deg)",
              boxShadow: "0 18px 40px rgba(0,0,0,.35)",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", gap: 40, fontSize: 20, color: "#5b6370" }}>
              <span>Toplam</span>
              <span>Ücretsiz</span>
            </div>
            <div style={{ fontSize: 60, letterSpacing: -2, color: "#ff5a1f", lineHeight: 1 }}>0,00 TL</div>
          </div>
        </div>
      </div>
    ),
    { ...size, fonts: [{ name: "Geist", data: geist, style: "normal", weight: 400 }] },
  );
}
