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

const C = {
  ink: "#0a0a0b",
  mut: "#5b6370",
  line: "#ececef",
  soft: "#f6f6f7",
  acc: "#ff5a1f",
  accSoft: "#fff1ea",
  font: "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif",
};

/** Bağlantılarda kullanılan site adresi. */
function siteBase(): string {
  const raw = process.env.PUBLIC_BASE_URL ?? "";
  return (raw.startsWith("https://") ? raw : "https://menuce.wutify.com").replace(/\/+$/, "");
}

/**
 * Logo görsel değil, metin: görselleri engelleyen istemcilerde ve site yayında değilken de görünür.
 * Turuncu "M" yayı markanın simgesini, beyaz yazı kelime markasını taşır.
 */
const LOGO = `<table role="presentation" cellpadding="0" cellspacing="0"><tr>
<td style="width:30px;height:30px;border-radius:9px;background:${C.acc};color:#fff;font-weight:900;font-size:17px;text-align:center;line-height:30px">M</td>
<td style="padding-left:10px;color:#fff;font-size:21px;font-weight:800;letter-spacing:-.6px">Menüce</td>
</tr></table>`;

/**
 * Ortak kabuk: koyu üst bant + logo, beyaz kart, alt bilgi. `preheader` gelen kutusunda konu
 * satırının yanında görünen önizleme metnidir (gövdede gizli).
 */
function layout(p: { title: string; preheader: string; body: string; footer?: string }): string {
  const footer = p.footer ?? "Menüce · Restoranlar için QR menü ve sipariş sistemi";
  return `<!doctype html><html lang="tr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${escapeHtml(p.title)}</title></head>
<body style="margin:0;padding:0;background:${C.soft};font-family:${C.font};color:${C.ink};-webkit-font-smoothing:antialiased">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${escapeHtml(p.preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.soft}"><tr><td align="center" style="padding:28px 12px 40px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:580px">
<tr><td style="background:${C.ink};border-radius:18px 18px 0 0;padding:22px 30px">
${LOGO}
</td></tr>
<tr><td style="height:4px;background:${C.acc};line-height:4px;font-size:0">&nbsp;</td></tr>
<tr><td style="background:#fff;border:1px solid ${C.line};border-top:0;border-radius:0 0 18px 18px;padding:30px 30px 32px;font-size:15px;line-height:1.6">${p.body}</td></tr>
<tr><td style="padding:18px 8px 0;text-align:center;font-size:12px;line-height:1.6;color:#8a8f99">${escapeHtml(footer)}<br><a href="${siteBase()}" style="color:#8a8f99">menuce.wutify.com</a></td></tr>
</table></td></tr></table></body></html>`;
}

function eyebrow(text: string): string {
  return `<p style="margin:0 0 6px;font-size:12px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:${C.acc}">${escapeHtml(text)}</p>`;
}

function heading(text: string): string {
  return `<h1 style="margin:0 0 10px;font-size:24px;line-height:1.25;letter-spacing:-.6px;font-weight:800">${escapeHtml(text)}</h1>`;
}

function rows(pairs: [string, string][]): string {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:18px 0 0;border:1px solid ${C.line};border-radius:12px;border-collapse:separate;font-size:14px">${pairs
    .map(
      ([k, v], i) =>
        `<tr><td style="padding:11px 16px;color:${C.mut};width:130px;vertical-align:top;${i ? `border-top:1px solid ${C.line};` : ""}">${escapeHtml(k)}</td><td style="padding:11px 16px;font-weight:600;${i ? `border-top:1px solid ${C.line};` : ""}">${escapeHtml(v)}</td></tr>`,
    )
    .join("")}</table>`;
}

function button(href: string, label: string, kind: "solid" | "ghost" = "solid"): string {
  const style =
    kind === "solid"
      ? `background:${C.ink};color:#fff;border:1px solid ${C.ink}`
      : `background:#fff;color:${C.ink};border:1px solid #d6d7dc`;
  return `<a href="${escapeHtml(href)}" style="display:inline-block;${style};text-decoration:none;padding:12px 22px;border-radius:999px;font-weight:700;font-size:14px;margin:0 8px 8px 0">${escapeHtml(label)}</a>`;
}

function buttons(...html: string[]): string {
  return `<div style="margin:24px 0 0">${html.join("")}</div>`;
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
    html: layout({
      title: "Yeni restoran kaydı",
      preheader: `${p.restaurantName} kaydoldu, 7 günlük deneme başladı.`,
      body: `${eyebrow("Yeni kayıt")}${heading(`${p.restaurantName} aramıza katıldı`)}
<p style="margin:0;color:${C.mut}">7 günlük ücretsiz deneme başladı. Bu e-postayı yanıtlarsanız doğrudan yöneticiye yazarsınız.</p>
${rows(pairs)}${buttons(button(link, "Platform panelinde aç"), button(`mailto:${p.adminEmail}`, "Yöneticiye yaz", "ghost"))}`,
    }),
    text: `Yeni restoran kaydoldu\n\n${pairs.map(([k, v]) => `${k}: ${v}`).join("\n")}\n\n${link}`,
    replyTo: p.adminEmail,
  };
}

/** Kaydolan restoran yöneticisine: hoş geldin ve ilk adımlar. */
export function welcomeEmail(p: { name: string; restaurantName: string; trialEndsAt: Date; baseUrl: string }) {
  const steps: [string, string][] = [
    ["Menünüzü kurun", "Kategori ve ürünleri ekleyin: fotoğraf, fiyat, alerjen."],
    ["Masaları hazırlayın", "Şube ve masaları oluşturun, masa QR kodlarını yazdırın."],
    ["Ekibinizi ekleyin", "Garson, kasa ve mutfak hesaplarını açın."],
  ];
  const end = dateFmt.format(p.trialEndsAt);
  const stepHtml = steps
    .map(
      ([t, d], i) => `<tr><td style="width:40px;vertical-align:top;padding:10px 0">
<div style="width:28px;height:28px;line-height:28px;border-radius:999px;background:${C.accSoft};color:${C.acc};font-weight:800;font-size:13px;text-align:center">${i + 1}</div></td>
<td style="padding:10px 0;vertical-align:top"><div style="font-weight:700">${escapeHtml(t)}</div><div style="color:${C.mut};font-size:14px">${escapeHtml(d)}</div></td></tr>`,
    )
    .join("");
  return {
    subject: `Menüce'ye hoş geldiniz, ${p.restaurantName}`,
    html: layout({
      title: "Menüce'ye hoş geldiniz",
      preheader: `Ücretsiz deneme ${end} tarihine kadar. Üç adımda başlayın.`,
      body: `${eyebrow("Hoş geldiniz")}${heading(`Merhaba ${p.name}, hesabınız hazır`)}
<p style="margin:0;color:${C.mut}"><b style="color:${C.ink}">${escapeHtml(p.restaurantName)}</b> için ücretsiz deneme süreniz <b style="color:${C.ink}">${escapeHtml(end)}</b> tarihine kadar sürer. Kredi kartı gerekmez.</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:20px 0 0;border-top:1px solid ${C.line}">${stepHtml}</table>
${buttons(button(`${p.baseUrl}/panel`, "Panele git"))}
<p style="margin:14px 0 0;font-size:13px;color:${C.mut}">Takıldığınız bir yer olursa bu e-postayı yanıtlamanız yeterli.</p>`,
    }),
    text: `Hoş geldiniz, ${p.name}!\n\n${p.restaurantName} hesabınız hazır. Ücretsiz deneme ${end} tarihine kadar sürer.\n\n${steps
      .map(([t, d], i) => `${i + 1}. ${t}: ${d}`)
      .join("\n")}\n\nPanel: ${p.baseUrl}/panel`,
  };
}

/** Platform sahibine: tanıtım sayfasındaki iletişim formu. Yanıtla → doğrudan gönderene gider. */
export function contactEmail(p: { name: string; email: string; phone?: string; restaurant?: string; message: string; at: Date }) {
  const initial = (p.name.trim()[0] ?? "?").toLocaleUpperCase("tr-TR");
  const subjectLine = `İletişim formu: ${p.name}${p.restaurant ? ` (${p.restaurant})` : ""}`;
  const contactLines = [
    `<a href="mailto:${escapeHtml(p.email)}" style="color:${C.ink};text-decoration:none">${escapeHtml(p.email)}</a>`,
    ...(p.phone ? [`<a href="tel:${escapeHtml(p.phone.replace(/[^0-9+]/g, ""))}" style="color:${C.ink};text-decoration:none">${escapeHtml(p.phone)}</a>`] : []),
  ].join(`<span style="color:#c4c6cc">&nbsp;·&nbsp;</span>`);
  const sender = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:20px 0 0;background:${C.soft};border-radius:14px">
<tr><td style="width:64px;padding:16px 0 16px 16px;vertical-align:top">
<div style="width:44px;height:44px;line-height:44px;border-radius:999px;background:${C.acc};color:#fff;font-weight:800;font-size:18px;text-align:center">${escapeHtml(initial)}</div></td>
<td style="padding:16px 16px 16px 4px;vertical-align:top">
<div style="font-weight:800;font-size:16px">${escapeHtml(p.name)}</div>
${p.restaurant ? `<div style="color:${C.mut};font-size:14px">${escapeHtml(p.restaurant)}</div>` : ""}
<div style="font-size:14px;margin-top:4px">${contactLines}</div></td></tr></table>`;
  const message = `<div style="margin:18px 0 0;border-left:3px solid ${C.acc};padding:4px 0 4px 16px;white-space:pre-wrap;font-size:15px;line-height:1.65">${escapeHtml(p.message)}</div>`;
  const reply = `mailto:${p.email}?subject=${encodeURIComponent("Menüce: mesajınız hakkında")}`;
  const pairs: [string, string][] = [
    ["Ad", p.name],
    ["E-posta", p.email],
    ...(p.phone ? ([["Telefon", p.phone]] as [string, string][]) : []),
    ...(p.restaurant ? ([["Restoran", p.restaurant]] as [string, string][]) : []),
    ["Zaman", dateTimeFmt.format(p.at)],
  ];
  return {
    subject: subjectLine,
    html: layout({
      title: "İletişim formu",
      preheader: p.message.slice(0, 120),
      body: `${eyebrow("İletişim formu")}${heading("Yeni bir mesajınız var")}
<p style="margin:0;color:${C.mut};font-size:14px">${escapeHtml(dateTimeFmt.format(p.at))} · menuce.wutify.com</p>
${sender}${message}
${buttons(button(reply, "Yanıtla"), ...(p.phone ? [button(`tel:${p.phone.replace(/[^0-9+]/g, "")}`, "Ara", "ghost")] : []))}
<p style="margin:10px 0 0;font-size:13px;color:${C.mut}">Bu e-postayı doğrudan yanıtlarsanız da cevabınız ${escapeHtml(p.email)} adresine gider.</p>`,
      footer: "Bu mesaj Menüce tanıtım sayfasındaki iletişim formundan gönderildi.",
    }),
    text: `${pairs.map(([k, v]) => `${k}: ${v}`).join("\n")}\n\n${p.message}`,
    replyTo: p.email,
  };
}
