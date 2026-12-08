"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { Camera, Languages, Loader2, Printer, Sparkles, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useServerAction } from "@/hooks/use-server-action";
import { kurusToInput, parseLiraToKurus } from "@/lib/money";
import {
  importMenuAction,
  readMenuFromImagesAction,
  saveDescriptionsAction,
  suggestMissingDescriptionsAction,
} from "@/features/menu/ai-actions";

/**
 * Menü araçları: yapay zekâ ile fotoğraftan aktarma ve eksik açıklamaları tamamlama, çeviri ekranı,
 * yazdırılabilir menü. Yapay zekâ hiçbir şeyi kendiliğinden kaydetmez: öneri gösterilir, yönetici
 * düzenler ve onaylar.
 */
export function MenuTools({ menuId, ai, missingDescriptions }: { menuId: string; ai: boolean; missingDescriptions: number }) {
  const [dialog, setDialog] = useState<"import" | "describe" | null>(null);
  return (
    <div className="mb-4 flex flex-wrap items-center gap-2">
      {ai && (
        <>
          <Button variant="outline" onClick={() => setDialog("import")}>
            <Camera />
            Fotoğraftan menü aktar
          </Button>
          <Button variant="outline" onClick={() => setDialog("describe")} disabled={missingDescriptions === 0} title={missingDescriptions === 0 ? "Tüm ürünlerin açıklaması var" : undefined}>
            <Sparkles />
            Eksik açıklamaları yaz{missingDescriptions > 0 && ` (${missingDescriptions})`}
          </Button>
        </>
      )}
      <Button variant="outline" nativeButton={false} render={<Link href={`/panel/menuler/${menuId}/ceviri`} />}>
        <Languages />
        Çeviriler
      </Button>
      <Button variant="outline" nativeButton={false} render={<Link href={`/yazdir/${menuId}`} target="_blank" />}>
        <Printer />
        Yazdır / PDF
      </Button>
      <Dialog open={dialog === "import"} onOpenChange={(o) => !o && setDialog(null)}>
        <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-3xl">
          {dialog === "import" && <ImportFlow menuId={menuId} onDone={() => setDialog(null)} />}
        </DialogContent>
      </Dialog>
      <Dialog open={dialog === "describe"} onOpenChange={(o) => !o && setDialog(null)}>
        <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-2xl">
          {dialog === "describe" && <DescribeFlow menuId={menuId} onDone={() => setDialog(null)} />}
        </DialogContent>
      </Dialog>
    </div>
  );
}

// ───────────── Fotoğraftan menü aktarma ─────────────

interface DraftItem {
  key: string;
  include: boolean;
  name: string;
  description: string;
  price: string;
}
interface DraftCategory {
  key: string;
  name: string;
  items: DraftItem[];
}

function ImportFlow({ menuId, onDone }: { menuId: string; onDone: () => void }) {
  const read = useServerAction();
  const save = useServerAction();
  const input = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [draft, setDraft] = useState<DraftCategory[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  function analyse() {
    const fd = new FormData();
    files.forEach((f) => fd.append("files", f));
    setError(null);
    read.run(() => readMenuFromImagesAction(fd), {
      onSuccess: (d) =>
        setDraft(
          d.categories.map((c, ci) => ({
            key: `c${ci}`,
            name: c.name,
            items: c.items.map((i, ii) => ({
              key: `c${ci}i${ii}`,
              include: true,
              name: i.name,
              description: i.description ?? "",
              price: kurusToInput(i.priceKurus),
            })),
          })),
        ),
    });
  }

  const patchItem = (ck: string, ik: string, p: Partial<DraftItem>) =>
    setDraft((d) => d?.map((c) => (c.key !== ck ? c : { ...c, items: c.items.map((i) => (i.key === ik ? { ...i, ...p } : i)) })) ?? null);

  function importAll() {
    if (!draft) return;
    const categories: { name: string; items: { name: string; description: string | null; priceKurus: number }[] }[] = [];
    for (const c of draft) {
      const items: { name: string; description: string | null; priceKurus: number }[] = [];
      for (const i of c.items.filter((x) => x.include)) {
        const priceKurus = parseLiraToKurus(i.price);
        if (priceKurus === null || !i.name.trim()) {
          setError(`"${i.name || "adsız ürün"}" için ad ve geçerli bir fiyat girin ya da işaretini kaldırın.`);
          return;
        }
        items.push({ name: i.name, description: i.description || null, priceKurus });
      }
      if (items.length) categories.push({ name: c.name.trim() || "Menü", items });
    }
    if (categories.length === 0) {
      setError("Aktarılacak ürün seçilmedi.");
      return;
    }
    setError(null);
    save.run(() => importMenuAction(menuId, { categories }), {
      onSuccess: (r) => {
        toast.success(`${r.createdItems} ürün eklendi${r.createdCategories ? `, ${r.createdCategories} yeni kategori` : ""}`);
        onDone();
      },
    });
  }

  const selected = draft?.reduce((n, c) => n + c.items.filter((i) => i.include).length, 0) ?? 0;

  return (
    <>
      <DialogHeader>
        <DialogTitle>Fotoğraftan menü aktar</DialogTitle>
        <DialogDescription>
          Basılı menünüzün fotoğrafını yükleyin; yapay zekâ kategorileri, ürünleri ve fiyatları çıkarır. Siz kontrol edip
          onaylamadan hiçbir şey eklenmez. Ürünler bu menünün sonuna, aynı adlı kategori varsa onun içine eklenir.
        </DialogDescription>
      </DialogHeader>

      {!draft ? (
        <div className="flex flex-col gap-3">
          <input
            ref={input}
            type="file"
            multiple
            accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
            className="hidden"
            onChange={(e) => {
              const picked = [...(e.target.files ?? [])];
              setFiles((cur) => [...cur, ...picked].slice(0, 4));
              e.target.value = "";
            }}
          />
          <button
            type="button"
            onClick={() => input.current?.click()}
            className="flex flex-col items-center gap-2 rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground hover:border-iris hover:text-foreground"
          >
            <Camera className="size-7" aria-hidden />
            <span className="font-medium text-foreground">Fotoğraf seçin</span>
            <span>En fazla 4 sayfa · JPG, PNG, WebP, HEIC · düz ve net çekilmiş olsun</span>
          </button>
          {files.length > 0 && (
            <ul className="flex flex-col divide-y rounded-lg border text-sm">
              {files.map((f, i) => (
                <li key={`${f.name}-${i}`} className="flex items-center justify-between gap-2 px-3 py-2">
                  <span className="truncate">{f.name}</span>
                  <Button type="button" variant="ghost" size="icon" aria-label={`${f.name} çıkar`} onClick={() => setFiles((l) => l.filter((_, j) => j !== i))}>
                    <X />
                  </Button>
                </li>
              ))}
            </ul>
          )}
          <DialogFooter>
            <Button size="lg" onClick={analyse} disabled={files.length === 0 || read.pending}>
              {read.pending ? <Loader2 className="animate-spin" /> : <Sparkles />}
              {read.pending ? "Menü okunuyor… (1 dakika kadar sürebilir)" : "Menüyü oku"}
            </Button>
          </DialogFooter>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <p className="rounded-lg bg-muted px-3 py-2 text-sm">
            Okunan ürünleri kontrol edin: adları, açıklamaları ve fiyatları düzeltebilir, istemediklerinizin işaretini
            kaldırabilirsiniz. Yapay zekâ fiyatı yanlış okuyabilir; özellikle fiyatlara bakın.
          </p>
          {draft.map((c) => (
            <section key={c.key} className="rounded-xl border">
              <header className="flex items-center gap-2 border-b p-2">
                <Input
                  value={c.name}
                  onChange={(e) => setDraft((d) => d?.map((x) => (x.key === c.key ? { ...x, name: e.target.value } : x)) ?? null)}
                  maxLength={60}
                  aria-label="Kategori adı"
                  className="font-semibold"
                />
                <Button type="button" variant="ghost" size="icon-lg" aria-label={`${c.name} kategorisini çıkar`} onClick={() => setDraft((d) => d?.filter((x) => x.key !== c.key) ?? null)}>
                  <Trash2 />
                </Button>
              </header>
              <div className="flex flex-col divide-y">
                {c.items.map((i) => (
                  <div key={i.key} className="grid grid-cols-[auto_minmax(0,1fr)_7rem] items-start gap-2 p-2">
                    <Checkbox className="mt-2.5" checked={i.include} onCheckedChange={(v) => patchItem(c.key, i.key, { include: !!v })} aria-label={`${i.name} aktarılsın`} />
                    <div className="flex flex-col gap-1.5">
                      <Input value={i.name} onChange={(e) => patchItem(c.key, i.key, { name: e.target.value })} maxLength={100} aria-label="Ürün adı" disabled={!i.include} />
                      <Input
                        value={i.description}
                        onChange={(e) => patchItem(c.key, i.key, { description: e.target.value })}
                        maxLength={500}
                        placeholder="Açıklama (isteğe bağlı)"
                        aria-label="Açıklama"
                        disabled={!i.include}
                        className="text-sm"
                      />
                    </div>
                    <Input value={i.price} onChange={(e) => patchItem(c.key, i.key, { price: e.target.value })} inputMode="decimal" aria-label="Fiyat (₺)" disabled={!i.include} className="text-right tabular-nums" />
                  </div>
                ))}
              </div>
            </section>
          ))}
          {error && <p className="text-sm text-destructive">{error}</p>}
          <DialogFooter className="gap-2 sm:justify-between">
            <Button variant="ghost" onClick={() => (setDraft(null), setFiles([]))}>
              Başka fotoğraf dene
            </Button>
            <Button size="lg" onClick={importAll} disabled={save.pending || selected === 0}>
              {save.pending ? "Ekleniyor…" : `${selected} ürünü menüye ekle`}
            </Button>
          </DialogFooter>
        </div>
      )}
    </>
  );
}

// ───────────── Eksik açıklamalar ─────────────

function DescribeFlow({ menuId, onDone }: { menuId: string; onDone: () => void }) {
  const suggest = useServerAction();
  const save = useServerAction();
  const [rows, setRows] = useState<{ itemId: string; name: string; category: string; text: string; include: boolean }[] | null>(null);

  function start() {
    suggest.run(() => suggestMissingDescriptionsAction(menuId), {
      onSuccess: (list) => {
        if (list.length === 0) toast.info("Açıklaması eksik ürün bulunamadı");
        setRows(list.map((r) => ({ itemId: r.itemId, name: r.name, category: r.category, text: r.suggestion, include: true })));
      },
    });
  }

  function saveAll() {
    const chosen = (rows ?? []).filter((r) => r.include && r.text.trim()).map((r) => ({ itemId: r.itemId, description: r.text }));
    if (chosen.length === 0) return;
    save.run(() => saveDescriptionsAction(menuId, chosen), {
      onSuccess: (r) => {
        toast.success(`${r.saved} ürünün açıklaması kaydedildi`);
        onDone();
      },
    });
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>Eksik açıklamaları yaz</DialogTitle>
        <DialogDescription>
          Açıklaması boş ürünler için yapay zekâ kısa birer açıklama önerir (tek seferde en fazla 40 ürün). Her birini
          düzenleyebilir ya da işaretini kaldırabilirsiniz; son söz sizde.
        </DialogDescription>
      </DialogHeader>
      {!rows ? (
        <DialogFooter>
          <Button size="lg" onClick={start} disabled={suggest.pending}>
            {suggest.pending ? <Loader2 className="animate-spin" /> : <Sparkles />}
            {suggest.pending ? "Açıklamalar yazılıyor…" : "Önerileri getir"}
          </Button>
        </DialogFooter>
      ) : (
        <div className="flex flex-col gap-3">
          {rows.map((r, n) => (
            <div key={r.itemId} className="flex gap-3 rounded-lg border p-3">
              <Checkbox className="mt-1" checked={r.include} onCheckedChange={(v) => setRows((l) => l!.map((x, j) => (j === n ? { ...x, include: !!v } : x)))} aria-label={`${r.name} açıklaması kaydedilsin`} />
              <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                <p className="text-sm">
                  <span className="font-medium">{r.name}</span> <span className="text-muted-foreground">· {r.category}</span>
                </p>
                <Textarea
                  value={r.text}
                  onChange={(e) => setRows((l) => l!.map((x, j) => (j === n ? { ...x, text: e.target.value } : x)))}
                  maxLength={500}
                  rows={2}
                  disabled={!r.include}
                  aria-label={`${r.name} açıklaması`}
                />
              </div>
            </div>
          ))}
          <DialogFooter>
            <Button size="lg" onClick={saveAll} disabled={save.pending || !rows.some((r) => r.include && r.text.trim())}>
              {save.pending ? "Kaydediliyor…" : `Seçilenleri kaydet (${rows.filter((r) => r.include && r.text.trim()).length})`}
            </Button>
          </DialogFooter>
        </div>
      )}
    </>
  );
}

