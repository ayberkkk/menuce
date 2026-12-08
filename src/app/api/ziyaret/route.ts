import { isRateLimited, recordHit } from "@/lib/rate-limit";
import { classifyVisit, recordMenuVisit } from "@/server/services/public/visit";

/**
 * QR menü açılışı (navigator.sendBeacon). Gövde: { r: restoran slug, b: şube slug, k?: "qr"|"table", ref?: document.referrer }.
 * Yanıt her zaman 204: misafirin sayfasını hiçbir şekilde etkilemez, hata ayrıntısı da sızdırmaz.
 */
export async function POST(request: Request) {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "yerel";
  const key = `ziyaret:${ip}`;
  // Bir cihazdan dakikada en fazla 20 sayım (yenileme yağmuru istatistiği şişirmesin)
  if (isRateLimited(key, 20, 60_000)) return new Response(null, { status: 204 });
  recordHit(key);
  try {
    const raw = await request.text();
    if (raw.length > 2000) return new Response(null, { status: 204 });
    const body = JSON.parse(raw) as { r?: unknown; b?: unknown; k?: unknown; ref?: unknown };
    if (typeof body.r === "string" && typeof body.b === "string") {
      const source = classifyVisit(typeof body.k === "string" ? body.k : null, typeof body.ref === "string" ? body.ref : null);
      await recordMenuVisit(body.r, body.b, source);
    }
  } catch (error) {
    console.error("[ziyaret] sayılamadı", error instanceof Error ? error.message : error);
  }
  return new Response(null, { status: 204 });
}
