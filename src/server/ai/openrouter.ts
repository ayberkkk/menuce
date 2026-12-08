import "server-only";
import { ConflictError } from "@/server/errors";
import { SITE, siteUrl } from "@/lib/site";

/**
 * Yapay zekâ: OpenRouter (https://openrouter.ai) üzerinden ücretsiz modeller.
 *
 * - Anahtar yoksa (OPENROUTER_API_KEY) yapay zekâ düğmeleri gizlenir; uygulama çalışmaya devam eder.
 * - Model OPENROUTER_MODEL ile değiştirilebilir. İstek önce bu modele gider; meşgulse/kaldırılmışsa
 *   OpenRouter yedek listedeki modele geçer ("openrouter/free": o an müsait bir ücretsiz model).
 * - Ücretsiz modellerin hız sınırı düşüktür; hata kullanıcıya sade bir mesajla döner, asla çökmez.
 * - Gönderilen tek şey menü metni/fotoğrafıdır. Misafir ya da personel verisi gönderilmez.
 */

const ENDPOINT = "https://openrouter.ai/api/v1/chat/completions";
const DEFAULT_MODEL = "google/gemma-4-31b-it:free";
const FALLBACK_MODEL = "openrouter/free";

export const aiEnabled = () => !!process.env.OPENROUTER_API_KEY;
/** Kullanılan model (panelde göstermek için) */
export const aiModel = () => process.env.OPENROUTER_MODEL?.trim() || DEFAULT_MODEL;

export type AiContent = string | ({ type: "text"; text: string } | { type: "image_url"; image_url: { url: string } })[];

export interface AiRequest {
  system: string;
  user: AiContent;
  /** Uzun yanıt beklenen işler için (çeviri, fotoğraftan menü) */
  maxTokens?: number;
  temperature?: number;
  timeoutMs?: number;
}

export class AiError extends ConflictError {}

type FetchLike = (url: string, init: RequestInit) => Promise<Response>;

export async function aiComplete(req: AiRequest, fetchImpl: FetchLike = fetch): Promise<string> {
  const key = process.env.OPENROUTER_API_KEY;
  if (!key) throw new AiError("Yapay zekâ bu sunucuda kapalı (OPENROUTER_API_KEY tanımlı değil).");
  const model = process.env.OPENROUTER_MODEL?.trim() || DEFAULT_MODEL;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), req.timeoutMs ?? 60_000);
  let res: Response;
  try {
    res = await fetchImpl(ENDPOINT, {
      method: "POST",
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
        // OpenRouter'ın uygulama sıralamasında görünen ad (isteğe bağlı)
        "HTTP-Referer": siteUrl(),
        "X-Title": SITE.name,
      },
      body: JSON.stringify({
        model,
        models: model === FALLBACK_MODEL ? [model] : [model, FALLBACK_MODEL],
        messages: [
          { role: "system", content: req.system },
          { role: "user", content: req.user },
        ],
        max_tokens: req.maxTokens ?? 800,
        temperature: req.temperature ?? 0.4,
      }),
    });
  } catch (error) {
    const timedOut = error instanceof Error && error.name === "AbortError";
    console.error("[yapay-zeka] istek başarısız", timedOut ? "zaman aşımı" : error);
    throw new AiError(timedOut ? "Yapay zekâ zamanında yanıt vermedi. Biraz sonra tekrar deneyin." : "Yapay zekâya ulaşılamadı. Biraz sonra tekrar deneyin.");
  } finally {
    clearTimeout(timer);
  }
  if (!res.ok) {
    const detail = (await res.text().catch(() => "")).slice(0, 300);
    console.error(`[yapay-zeka] HTTP ${res.status}`, detail);
    if (res.status === 429) throw new AiError("Ücretsiz yapay zekâ şu an yoğun. Bir dakika sonra tekrar deneyin.");
    if (res.status === 401 || res.status === 403) throw new AiError("Yapay zekâ anahtarı geçersiz. Sunucu ayarlarını kontrol edin.");
    throw new AiError("Yapay zekâ isteği tamamlanamadı. Biraz sonra tekrar deneyin.");
  }
  const data = (await res.json().catch(() => null)) as {
    choices?: { message?: { content?: string | null } }[];
    error?: { message?: string };
  } | null;
  const text = data?.choices?.[0]?.message?.content?.trim();
  if (!text) {
    console.error("[yapay-zeka] boş yanıt", data?.error?.message ?? "");
    throw new AiError("Yapay zekâ boş yanıt verdi. Tekrar deneyin.");
  }
  return text;
}

/**
 * Yanıttaki JSON'u çıkarır. Modeller bazen ```json bloğu ya da açıklama ekler; ilk { … } ya da
 * [ … ] bloğu alınır. Ayrıştırılamazsa AiError.
 */
export function parseAiJson<T>(text: string): T {
  const cleaned = text.replace(/```(?:json)?/gi, "").trim();
  const candidates = [cleaned];
  const obj = cleaned.indexOf("{");
  const arr = cleaned.indexOf("[");
  const start = obj === -1 ? arr : arr === -1 ? obj : Math.min(obj, arr);
  if (start > -1) {
    const close = cleaned[start] === "{" ? "}" : "]";
    const end = cleaned.lastIndexOf(close);
    if (end > start) candidates.push(cleaned.slice(start, end + 1));
  }
  for (const c of candidates) {
    try {
      return JSON.parse(c) as T;
    } catch {
      // sıradaki aday
    }
  }
  throw new AiError("Yapay zekânın yanıtı okunamadı. Tekrar deneyin.");
}
