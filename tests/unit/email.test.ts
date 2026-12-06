import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { notifyOwner, sendEmail } from "@/server/email/send";
import { contactEmail, escapeHtml, newSignupEmail, welcomeEmail } from "@/server/email/templates";
import { contactSchema } from "@/lib/schemas";

const ENV = { ...process.env };
beforeEach(() => {
  process.env.RESEND_API_KEY = "re_test_anahtar";
  process.env.MAIL_FROM = "Menüce <bildirim@menuce.wutify.com>";
  process.env.MENUCE_NOTIFY_EMAIL = "sahip@example.com";
});
afterEach(() => {
  process.env = { ...ENV };
  vi.restoreAllMocks();
});

const msg = { to: "a@example.com", subject: "Konu", html: "<p>x</p>", text: "x" };
const okFetch = () =>
  vi.fn<(url: Parameters<typeof fetch>[0], init?: RequestInit) => Promise<Response>>(
    async () => new Response(JSON.stringify({ id: "em_1" }), { status: 200 }),
  );

describe("sendEmail", () => {
  it("Resend'e doğru isteği atar", async () => {
    const f = okFetch();
    const r = await sendEmail({ ...msg, replyTo: "yanit@example.com" }, f as unknown as typeof fetch);
    expect(r).toEqual({ ok: true, id: "em_1" });
    const [url, init] = f.mock.calls[0];
    expect(url).toBe("https://api.resend.com/emails");
    expect((init!.headers as Record<string, string>).Authorization).toBe("Bearer re_test_anahtar");
    expect(JSON.parse(init!.body as string)).toEqual({
      from: "Menüce <bildirim@menuce.wutify.com>",
      to: ["a@example.com"],
      subject: "Konu",
      html: "<p>x</p>",
      text: "x",
      reply_to: "yanit@example.com",
    });
  });

  it("anahtar yoksa göndermez ve hata fırlatmaz", async () => {
    delete process.env.RESEND_API_KEY;
    const f = okFetch();
    expect(await sendEmail(msg, f as unknown as typeof fetch)).toEqual({ ok: false, reason: "disabled" });
    expect(f).not.toHaveBeenCalled();
  });

  it("Resend hata döndürürse ya da ağ koparsa fırlatmaz", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const bad = vi.fn(async () => new Response("geçersiz alan adı", { status: 403 }));
    expect(await sendEmail(msg, bad as unknown as typeof fetch)).toEqual({ ok: false, reason: "error" });
    const down = vi.fn(async () => {
      throw new Error("ECONNRESET");
    });
    expect(await sendEmail(msg, down as unknown as typeof fetch)).toEqual({ ok: false, reason: "error" });
  });

  it("notifyOwner MENUCE_NOTIFY_EMAIL'e (virgülle birden çok) gönderir; tanımsızsa atlar", async () => {
    process.env.MENUCE_NOTIFY_EMAIL = "bir@example.com, iki@example.com";
    const f = okFetch();
    await notifyOwner({ subject: "s", html: "h", text: "t" }, f as unknown as typeof fetch);
    expect(JSON.parse(f.mock.calls[0][1]!.body as string).to).toEqual(["bir@example.com", "iki@example.com"]);

    delete process.env.MENUCE_NOTIFY_EMAIL;
    const g = okFetch();
    expect(await notifyOwner({ subject: "s", html: "h", text: "t" }, g as unknown as typeof fetch)).toEqual({
      ok: false,
      reason: "no-recipient",
    });
    expect(g).not.toHaveBeenCalled();
  });
});

describe("şablonlar", () => {
  const evil = `<script>alert("x")</script> & 'Kebap'`;

  it("escapeHtml", () => {
    expect(escapeHtml(evil)).toBe("&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; &#39;Kebap&#39;");
  });

  it("kullanıcı girdisi HTML'e kaçışlanarak yazılır", () => {
    const at = new Date("2026-12-06T10:00:00Z");
    const all = [
      newSignupEmail({
        restaurantName: evil,
        slug: "x",
        adminName: evil,
        adminEmail: "a@example.com",
        trialEndsAt: at,
        restaurantId: "r1",
        baseUrl: "https://menuce.wutify.com",
        at,
      }),
      welcomeEmail({ name: evil, restaurantName: evil, trialEndsAt: at, baseUrl: "https://menuce.wutify.com" }),
      contactEmail({ name: evil, email: "a@example.com", message: evil, restaurant: evil, at }),
    ];
    for (const e of all) {
      expect(e.html).not.toContain("<script>");
      expect(e.html).toContain("&lt;script&gt;");
    }
  });

  it("yeni kayıt bildirimi: konu, bağlantı, yanıt adresi", () => {
    const at = new Date("2026-12-06T10:00:00Z");
    const e = newSignupEmail({
      restaurantName: "Örnek Kebap",
      slug: "ornek-kebap",
      adminName: "Ali",
      adminEmail: "ali@example.com",
      trialEndsAt: new Date("2026-12-13T10:00:00Z"),
      restaurantId: "r1",
      baseUrl: "https://menuce.wutify.com",
      at,
    });
    expect(e.subject).toBe("Yeni kayıt: Örnek Kebap");
    expect(e.replyTo).toBe("ali@example.com");
    expect(e.html).toContain("https://menuce.wutify.com/platform/restoranlar/r1");
    expect(e.text).toContain("Deneme bitişi: 13 Aralık 2026");
  });

  it("iletişim e-postası yanıtı gönderene yönlendirir", () => {
    const e = contactEmail({ name: "Ayşe", email: "ayse@example.com", message: "Merhaba, demo ister misiniz?", at: new Date() });
    expect(e.replyTo).toBe("ayse@example.com");
    expect(e.subject).toBe("İletişim formu: Ayşe");
  });
});

describe("contactSchema", () => {
  it("geçerli mesaj; boş isteğe bağlı alanlar undefined olur", () => {
    const r = contactSchema.parse({ name: " Ayşe ", email: "AYSE@Example.com", phone: "", restaurant: "", message: "Demo istiyorum lütfen" });
    expect(r).toEqual({ name: "Ayşe", email: "ayse@example.com", phone: undefined, restaurant: undefined, message: "Demo istiyorum lütfen" });
  });

  it("kısa mesaj, hatalı e-posta ve telefon reddedilir", () => {
    const r = contactSchema.safeParse({ name: "A", email: "x", phone: "abc", message: "kısa" });
    expect(r.success).toBe(false);
    const fields = new Set(r.error!.issues.map((i) => i.path[0]));
    expect(fields).toEqual(new Set(["name", "email", "phone", "message"]));
  });
});
