import "server-only";

/**
 * E-posta gönderimi (Resend, https://resend.com). Ayarlar .env'de:
 *   RESEND_API_KEY       Resend API anahtarı (yoksa e-posta gönderilmez, yalnızca loglanır)
 *   MAIL_FROM            Gönderen; alan adı Resend'de doğrulanmış olmalı (ör. "Menüce <bildirim@menuce.wutify.com>")
 *   MENUCE_NOTIFY_EMAIL  Platform bildirimlerinin (yeni kayıt, iletişim formu) gideceği adres(ler), virgülle
 *
 * Gönderim hiçbir zaman çağıranı düşürmez: hata loglanır ve { ok: false } döner.
 * E-posta asıl işin (kayıt, sipariş) parçası değil, yan bildirimdir.
 */

export interface EmailMessage {
  to: string | string[];
  subject: string;
  html: string;
  text: string;
  replyTo?: string;
}

export type SendResult = { ok: true; id: string } | { ok: false; reason: "disabled" | "no-recipient" | "error" };

const RESEND_URL = "https://api.resend.com/emails";
const DEFAULT_FROM = "Menüce <bildirim@menuce.wutify.com>";
const TIMEOUT_MS = 10_000;

function recipients(to: string | string[]): string[] {
  return (Array.isArray(to) ? to : to.split(","))
    .map((s) => s.trim())
    .filter(Boolean);
}

export async function sendEmail(msg: EmailMessage, fetchImpl: typeof fetch = fetch): Promise<SendResult> {
  const to = recipients(msg.to);
  if (to.length === 0) return { ok: false, reason: "no-recipient" };
  const key = process.env.RESEND_API_KEY;
  if (!key) {
    if (process.env.NODE_ENV !== "test") console.info(`[e-posta] RESEND_API_KEY yok, gönderilmedi: "${msg.subject}"`);
    return { ok: false, reason: "disabled" };
  }
  try {
    const res = await fetchImpl(RESEND_URL, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: process.env.MAIL_FROM || DEFAULT_FROM,
        to,
        subject: msg.subject,
        html: msg.html,
        text: msg.text,
        ...(msg.replyTo ? { reply_to: msg.replyTo } : {}),
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) {
      console.error(`[e-posta] Resend ${res.status}: ${(await res.text()).slice(0, 300)}`);
      return { ok: false, reason: "error" };
    }
    const body = (await res.json()) as { id?: string };
    // Teslim durumu Resend panelinde (Emails) bu kimlikle izlenir; alıcı adresi loga yazılmaz
    if (process.env.NODE_ENV !== "test") console.info(`[e-posta] Resend kabul etti: id=${body.id} "${msg.subject}"`);
    return { ok: true, id: body.id ?? "" };
  } catch (error) {
    console.error("[e-posta] gönderilemedi:", error instanceof Error ? error.message : error);
    return { ok: false, reason: "error" };
  }
}

/** Platform sahibine (MENUCE_NOTIFY_EMAIL) bildirim. Adres tanımlı değilse sessizce atlanır. */
export function notifyOwner(msg: Omit<EmailMessage, "to">, fetchImpl?: typeof fetch): Promise<SendResult> {
  return sendEmail({ ...msg, to: process.env.MENUCE_NOTIFY_EMAIL ?? "" }, fetchImpl);
}
