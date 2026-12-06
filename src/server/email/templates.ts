import "server-only";

/**
 * E-posta şablonları: her biri { subject, html, text } döner. Kullanıcıdan gelen her değer
 * HTML'e kaçışlanarak yazılır. Tasarım, e-posta istemcilerinde güvenli olan basit tablo/inline stil.
 */

export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

const dateFmt = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Istanbul" });
const dateTimeFmt = new Intl.DateTimeFormat("tr-TR", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Istanbul" });

function layout(title: string, body: string, footer = "Menüce · Menün cebinde"): string {
  return `<!doctype html><html lang="tr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${escapeHtml(title)}</title></head>
<body style="margin:0;background:#f4f4f6;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#14161b">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="padding:32px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fff;border-radius:14px;border:1px solid #e7e7ec">
<tr><td style="padding:22px 28px;border-bottom:1px solid #efeff3;font-size:18px;font-weight:700;letter-spacing:-.3px">
<span style="display:inline-block;width:26px;height:26px;line-height:26px;text-align:center;border-radius:7px;background:#7c74ee;color:#fff;font-size:15px;margin-right:8px">M</span>Menüce</td></tr>
<tr><td style="padding:26px 28px;font-size:15px;line-height:1.6">${body}</td></tr>
<tr><td style="padding:16px 28px;border-top:1px solid #efeff3;font-size:12px;color:#8a8f99">${escapeHtml(footer)}</td></tr>
</table></td></tr></table></body></html>`;
}

function rows(pairs: [string, string][]): string {
  return `<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;margin:14px 0;font-size:14px">${pairs
    .map(
      ([k, v]) =>
        `<tr><td style="padding:7px 0;color:#6b7180;width:140px;vertical-align:top">${escapeHtml(k)}</td><td style="padding:7px 0;font-weight:600">${escapeHtml(v)}</td></tr>`,
    )
    .join("")}</table>`;
}

function button(href: string, label: string): string {
  return `<p style="margin:22px 0 4px"><a href="${escapeHtml(href)}" style="display:inline-block;background:#14161b;color:#fff;text-decoration:none;padding:12px 20px;border-radius:10px;font-weight:600">${escapeHtml(label)}</a></p>`;
}

/** Platform sahibine: yeni restoran kaydoldu. */
export function newSignupEmail(p: {
  restaurantName: string;
  slug: string;
  adminName: string;
  adminEmail: string;
  trialEndsAt: Date;
  restaurantId: string;
  baseUrl: string;
  at: Date;
}) {
  const link = `${p.baseUrl}/platform/restoranlar/${p.restaurantId}`;
  const pairs: [string, string][] = [
    ["Restoran", p.restaurantName],
    ["Kısa ad", p.slug],
    ["Yönetici", p.adminName],
    ["E-posta", p.adminEmail],
    ["Deneme bitişi", dateFmt.format(p.trialEndsAt)],
    ["Kayıt zamanı", dateTimeFmt.format(p.at)],
  ];
  return {
    subject: `Yeni kayıt: ${p.restaurantName}`,
    html: layout(
      "Yeni restoran kaydı",
      `<h1 style="margin:0 0 6px;font-size:21px;letter-spacing:-.4px">Yeni restoran kaydoldu 🎉</h1>
<p style="margin:0;color:#4b5060">7 günlük deneme başladı. Yanıtla diyerek yöneticiye doğrudan yazabilirsiniz.</p>
${rows(pairs)}${button(link, "Platform panelinde aç")}`,
    ),
    text: `Yeni restoran kaydoldu\n\n${pairs.map(([k, v]) => `${k}: ${v}`).join("\n")}\n\n${link}`,
    replyTo: p.adminEmail,
  };
}

/** Kaydolan restoran yöneticisine: hoş geldin ve ilk adımlar. */
export function welcomeEmail(p: { name: string; restaurantName: string; trialEndsAt: Date; baseUrl: string }) {
  const steps = [
    "Menünüze kategori ve ürünleri ekleyin (fotoğraf, fiyat, alerjen).",
    "Şube ve masalarınızı oluşturun, masa QR kodlarını yazdırın.",
    "Personel ekleyin: garson, kasa ve mutfak hesapları.",
  ];
  const end = dateFmt.format(p.trialEndsAt);
  return {
    subject: `Menüce'ye hoş geldiniz, ${p.restaurantName}`,
    html: layout(
      "Menüce'ye hoş geldiniz",
      `<h1 style="margin:0 0 6px;font-size:21px;letter-spacing:-.4px">Hoş geldiniz, ${escapeHtml(p.name)}!</h1>
<p style="margin:0 0 14px;color:#4b5060"><b>${escapeHtml(p.restaurantName)}</b> hesabınız hazır. Ücretsiz deneme süreniz <b>${escapeHtml(end)}</b> tarihine kadar sürer; kredi kartı gerekmez.</p>
<p style="margin:0 0 6px;font-weight:600">Üç adımda başlayın</p>
<ol style="margin:0;padding-left:20px;color:#2b2f38">${steps.map((s) => `<li style="margin:4px 0">${escapeHtml(s)}</li>`).join("")}</ol>
${button(`${p.baseUrl}/panel`, "Panele git")}
<p style="margin:18px 0 0;font-size:13px;color:#6b7180">Sorunuz olursa bu e-postayı yanıtlamanız yeterli.</p>`,
    ),
    text: `Hoş geldiniz, ${p.name}!\n\n${p.restaurantName} hesabınız hazır. Ücretsiz deneme ${end} tarihine kadar sürer.\n\n${steps
      .map((s, i) => `${i + 1}. ${s}`)
      .join("\n")}\n\nPanel: ${p.baseUrl}/panel`,
  };
}

/** Platform sahibine: tanıtım sayfasındaki iletişim formu. Yanıtla → doğrudan gönderene gider. */
export function contactEmail(p: { name: string; email: string; phone?: string; restaurant?: string; message: string; at: Date }) {
  const pairs: [string, string][] = [
    ["Ad", p.name],
    ["E-posta", p.email],
    ...(p.phone ? ([["Telefon", p.phone]] as [string, string][]) : []),
    ...(p.restaurant ? ([["Restoran", p.restaurant]] as [string, string][]) : []),
    ["Zaman", dateTimeFmt.format(p.at)],
  ];
  return {
    subject: `İletişim formu: ${p.name}${p.restaurant ? ` (${p.restaurant})` : ""}`,
    html: layout(
      "İletişim formu",
      `<h1 style="margin:0 0 6px;font-size:21px;letter-spacing:-.4px">Yeni mesaj</h1>
${rows(pairs)}
<div style="white-space:pre-wrap;background:#f6f6f9;border-radius:10px;padding:14px 16px;font-size:14px">${escapeHtml(p.message)}</div>
<p style="margin:16px 0 0;font-size:13px;color:#6b7180">Yanıtla dediğinizde e-posta doğrudan ${escapeHtml(p.email)} adresine gider.</p>`,
    ),
    text: `${pairs.map(([k, v]) => `${k}: ${v}`).join("\n")}\n\n${p.message}`,
    replyTo: p.email,
  };
}
