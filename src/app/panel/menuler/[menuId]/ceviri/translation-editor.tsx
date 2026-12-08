"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Panel } from "@/components/app/page-header";
import { useServerAction } from "@/hooks/use-server-action";
import { MENU_LANGUAGES, isRtl, languageInfo, type MenuLanguage } from "@/lib/menu-languages";
import { cn } from "@/lib/utils";
import { saveTranslationsAction, setMenuLanguagesAction, suggestTranslationsAction } from "@/features/menu/ai-actions";
import type { MenuForTranslation } from "@/server/services/menu-content";

type Draft = Record<string, { name: string; description: string }>;

/** Seçili dilin mevcut çevirilerinden düzenlenebilir taslak */
function draftFor(menu: MenuForTranslation, lang: MenuLanguage): Draft {
  const d: Draft = {};
  for (const c of menu.categories) {
    d[c.id] = { name: c.translations[lang]?.name ?? "", description: "" };
    for (const i of c.items) d[i.id] = { name: i.translations[lang]?.name ?? "", description: i.translations[lang]?.description ?? "" };
  }
  return d;
}

export function TranslationEditor({ menu, ai }: { menu: MenuForTranslation; ai: boolean }) {
  const router = useRouter();
  const langs = useServerAction();
  const [enabled, setEnabled] = useState<MenuLanguage[]>(menu.languages);
  const [savedEnabled, setSavedEnabled] = useState<MenuLanguage[]>(menu.languages);
  const [lang, setLang] = useState<MenuLanguage | null>(menu.languages[0] ?? null);

  const langsDirty = [...enabled].sort().join() !== [...savedEnabled].sort().join();

  function saveLanguages() {
    langs.run(() => setMenuLanguagesAction(menu.id, enabled), {
      success: "Menü dilleri kaydedildi",
      onSuccess: (l) => {
        setSavedEnabled(l);
        if (!lang || !l.includes(lang)) setLang(l[0] ?? null);
        router.refresh();
      },
    });
  }

  return (
    <div className="flex flex-col gap-4">
      <Panel
        title="Menüde sunulan diller"
        description="Türkçe her zaman vardır. Seçtiğiniz diller QR menünün üstünde dil düğmesi olarak görünür; bu ayar tüm menüleriniz için geçerlidir."
        bodyClassName="flex flex-col gap-4 p-[18px]"
      >
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
          {MENU_LANGUAGES.map((l) => (
            <label key={l.code} className="flex min-h-10 items-center gap-2 rounded-lg border px-3 text-sm">
              <Checkbox checked={enabled.includes(l.code)} onCheckedChange={(v) => setEnabled((cur) => (v ? [...cur, l.code] : cur.filter((c) => c !== l.code)))} />
              <span lang={l.code}>{l.label}</span>
            </label>
          ))}
        </div>
        <div>
          <Button onClick={saveLanguages} disabled={!langsDirty || langs.pending}>
            {langs.pending ? "Kaydediliyor…" : "Dilleri kaydet"}
          </Button>
        </div>
      </Panel>

      {savedEnabled.length > 0 && lang && (
        <>
          <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Çevrilecek dil">
            {savedEnabled.map((code) => (
              <button
                key={code}
                type="button"
                role="tab"
                aria-selected={lang === code}
                onClick={() => setLang(code)}
                className={cn(
                  "h-9 rounded-full border px-4 text-sm font-medium transition",
                  lang === code ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted",
                )}
              >
                {languageInfo(code)?.label}
              </button>
            ))}
          </div>
          {/* Dil değişince taslak o dilin kayıtlı çevirileriyle yeniden kurulur */}
          <LanguageTable key={lang} menu={menu} lang={lang} ai={ai} />
        </>
      )}
    </div>
  );
}

function LanguageTable({ menu, lang, ai }: { menu: MenuForTranslation; lang: MenuLanguage; ai: boolean }) {
  const router = useRouter();
  const save = useServerAction();
  const suggest = useServerAction();
  const initial = useMemo(() => draftFor(menu, lang), [menu, lang]);
  const [draft, setDraft] = useState<Draft>(initial);
  const [aiFilled, setAiFilled] = useState<Set<string>>(new Set());
  const dirty = JSON.stringify(draft) !== JSON.stringify(initial);
  const rtl = isRtl(lang);

  const total = menu.categories.length + menu.categories.reduce((n, c) => n + c.items.length, 0);
  const done = Object.entries(draft).filter(([, v]) => v.name.trim()).length;

  function fill(onlyMissing: boolean) {
    suggest.run(() => suggestTranslationsAction(menu.id, lang, onlyMissing), {
      onSuccess: (s) => {
        const touched = new Set<string>();
        setDraft((d) => {
          const next = { ...d };
          for (const c of s.categories) {
            next[c.id] = { ...next[c.id], name: c.name };
            touched.add(c.id);
          }
          for (const i of s.items) {
            next[i.id] = { name: i.name, description: i.description ?? next[i.id]?.description ?? "" };
            touched.add(i.id);
          }
          return next;
        });
        setAiFilled(touched);
        toast.success(touched.size ? `${touched.size} satır çevrildi. Kontrol edip kaydedin.` : "Çevrilecek eksik satır yok");
      },
    });
  }

  function saveAll() {
    save.run(
      () =>
        saveTranslationsAction(menu.id, {
          lang,
          categories: menu.categories.map((c) => ({ id: c.id, name: draft[c.id]?.name ?? "" })),
          items: menu.categories.flatMap((c) => c.items.map((i) => ({ id: i.id, name: draft[i.id]?.name ?? "", description: draft[i.id]?.description ?? "" }))),
        }),
      {
        success: "Çeviriler kaydedildi",
        onSuccess: () => {
          setAiFilled(new Set());
          router.refresh();
        },
      },
    );
  }

  const set = (id: string, p: Partial<Draft[string]>) => setDraft((d) => ({ ...d, [id]: { ...d[id], ...p } }));
  const mark = (id: string) => aiFilled.has(id) && "bg-iris-soft/60";

  return (
    <Panel
      title={`${languageInfo(lang)?.label} çevirisi`}
      description={`${done}/${total} satır çevrildi. Boş bıraktığınız satır misafire Türkçe görünür.`}
      actions={
        ai ? (
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => fill(true)} disabled={suggest.pending}>
              {suggest.pending ? <Loader2 className="animate-spin" /> : <Sparkles />}
              Eksikleri yapay zekâ ile çevir
            </Button>
            <Button variant="ghost" size="sm" onClick={() => fill(false)} disabled={suggest.pending}>
              Tümünü yeniden çevir
            </Button>
          </div>
        ) : undefined
      }
      bodyClassName="flex flex-col"
    >
      {suggest.pending && (
        <p className="border-b bg-muted px-[18px] py-2 text-sm">Çeviriliyor… Uzun menülerde bir iki dakika sürebilir.</p>
      )}
      {menu.categories.length === 0 && <p className="p-[18px] text-sm text-muted-foreground">Bu menüde henüz ürün yok.</p>}
      {menu.categories.map((c) => (
        <section key={c.id} className="border-b last:border-b-0">
          <div className={cn("grid items-center gap-3 bg-muted/50 px-[18px] py-2 sm:grid-cols-2", mark(c.id))}>
            <span className="font-semibold">{c.name}</span>
            <Input value={draft[c.id]?.name ?? ""} onChange={(e) => set(c.id, { name: e.target.value })} maxLength={60} dir={rtl ? "rtl" : "ltr"} lang={lang} aria-label={`${c.name} kategorisi çevirisi`} placeholder={c.name} />
          </div>
          <div className="flex flex-col divide-y">
            {c.items.map((i) => (
              <div key={i.id} className={cn("grid gap-3 px-[18px] py-3 sm:grid-cols-2", mark(i.id))}>
                <div className="min-w-0">
                  <p className="font-medium">{i.name}</p>
                  {i.description && <p className="text-sm text-muted-foreground">{i.description}</p>}
                </div>
                <div className="flex flex-col gap-1.5" dir={rtl ? "rtl" : "ltr"} lang={lang}>
                  <Input value={draft[i.id]?.name ?? ""} onChange={(e) => set(i.id, { name: e.target.value })} maxLength={100} aria-label={`${i.name} adı çevirisi`} placeholder={i.name} />
                  {i.description && (
                    <Textarea
                      value={draft[i.id]?.description ?? ""}
                      onChange={(e) => set(i.id, { description: e.target.value })}
                      maxLength={500}
                      rows={2}
                      aria-label={`${i.name} açıklaması çevirisi`}
                      placeholder={i.description}
                      className="text-sm"
                    />
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      ))}
      <div className="sticky bottom-0 flex items-center justify-end gap-3 border-t bg-card/95 px-[18px] py-3 backdrop-blur">
        {dirty && <span className="text-sm text-muted-foreground">Kaydedilmemiş değişiklik var</span>}
        <Button size="lg" onClick={saveAll} disabled={!dirty || save.pending}>
          {save.pending ? "Kaydediliyor…" : "Çevirileri kaydet"}
        </Button>
      </div>
    </Panel>
  );
}
