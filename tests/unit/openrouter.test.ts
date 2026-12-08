import { afterEach, describe, expect, it, vi } from "vitest";
import { aiComplete, aiEnabled, parseAiJson } from "@/server/ai/openrouter";

const ok = (content: string) => new Response(JSON.stringify({ choices: [{ message: { content } }] }), { status: 200 });

afterEach(() => vi.unstubAllEnvs());

describe("OpenRouter istemcisi", () => {
  it("anahtar yoksa kapalıdır ve istek atmadan anlaşılır hata verir", async () => {
    vi.stubEnv("OPENROUTER_API_KEY", "");
    const fetchImpl = vi.fn<(url: string, init: RequestInit) => Promise<Response>>();
    expect(aiEnabled()).toBe(false);
    await expect(aiComplete({ system: "s", user: "u" }, fetchImpl)).rejects.toThrow(/kapalı/);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("modeli ve yedek modeli gönderir, yanıt metnini döner", async () => {
    vi.stubEnv("OPENROUTER_API_KEY", "test-anahtar");
    vi.stubEnv("OPENROUTER_MODEL", "");
    const fetchImpl = vi.fn<(url: string, init: RequestInit) => Promise<Response>>(async () => ok("  merhaba  "));
    expect(await aiComplete({ system: "s", user: "u" }, fetchImpl)).toBe("merhaba");
    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe("https://openrouter.ai/api/v1/chat/completions");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer test-anahtar");
    const body = JSON.parse(String(init.body));
    expect(body.models).toEqual(["google/gemma-4-31b-it:free", "openrouter/free"]);
    expect(body.messages).toEqual([
      { role: "system", content: "s" },
      { role: "user", content: "u" },
    ]);
  });

  it("429 ve boş yanıt kullanıcıya sade mesajla döner", async () => {
    vi.stubEnv("OPENROUTER_API_KEY", "test-anahtar");
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(aiComplete({ system: "s", user: "u" }, async () => new Response("rate", { status: 429 }))).rejects.toThrow(/yoğun/);
    await expect(aiComplete({ system: "s", user: "u" }, async () => ok(""))).rejects.toThrow(/boş/);
    err.mockRestore();
  });

  it("JSON yanıtı kod bloğu ve açıklama içinden çıkarılır", () => {
    expect(parseAiJson('```json\n{"a":1}\n```')).toEqual({ a: 1 });
    expect(parseAiJson('İşte sonuç: [{"n":1}] umarım işinize yarar')).toEqual([{ n: 1 }]);
    expect(() => parseAiJson("json yok")).toThrow(/okunamadı/);
  });
});
