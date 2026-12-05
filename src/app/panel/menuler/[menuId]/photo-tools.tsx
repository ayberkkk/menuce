"use client";

import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, ImagePlus, Images, Loader2, TriangleAlert } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { NativeSelect } from "@/components/app/native-select";
import { setMenuItemImageAction } from "@/features/menu/actions";
import { matchFiles } from "@/lib/photo-match";
import { cn } from "@/lib/utils";
import type { MenuEditorData } from "@/server/services/menu";

type Item = MenuEditorData["categories"][number]["items"][number];

export const IMAGE_ACCEPT = "image/jpeg,image/png,image/webp,image/avif,image/heic,image/heif";
const MAX_BYTES = 5 * 1024 * 1024;

export function uploadItemPhoto(menuId: string, itemId: string, file: File) {
  const fd = new FormData();
  fd.set("file", file);
  return setMenuItemImageAction(menuId, itemId, fd);
}

/** Menü düzenleyicinin üst çubuğu: fotoğraf özeti, "yalnızca fotoğrafsızlar" süzgeci, toplu yükleme. */
export function PhotoToolbar({
  menuId,
  items,
  onlyMissing,
  onOnlyMissing,
}: {
  menuId: string;
  items: Item[];
  onlyMissing: boolean;
  onOnlyMissing: (v: boolean) => void;
}) {
  const withPhoto = items.filter((i) => i.imagePath).length;
  const missing = items.length - withPhoto;
  const [files, setFiles] = useState<File[] | null>(null);
  const input = useRef<HTMLInputElement>(null);
  if (items.length === 0) return null;

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border bg-card px-4 py-3">
      <div className="flex min-w-0 items-center gap-3">
        <span className={cn("grid size-9 shrink-0 place-items-center rounded-[9px]", missing ? "bg-[#fff7e8] text-[#a1600e]" : "bg-[#e8f6ef] text-[#127a52]")}>
          {missing ? <TriangleAlert className="size-4" aria-hidden /> : <CheckCircle2 className="size-4" aria-hidden />}
        </span>
        <div className="min-w-0">
          <p className="text-sm font-semibold">
            {items.length} üründen {withPhoto} tanesinde fotoğraf var
          </p>
          <p className="text-xs text-muted-foreground">
            {missing ? "Fotoğraflı ürünler QR menüde daha çok dikkat çeker." : "Bütün ürünlerin fotoğrafı var."}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {missing > 0 && (
          <Button variant={onlyMissing ? "default" : "outline"} aria-pressed={onlyMissing} onClick={() => onOnlyMissing(!onlyMissing)}>
            {onlyMissing ? "Tüm ürünleri göster" : `Fotoğrafsız ${missing} ürünü göster`}
          </Button>
        )}
        <Button variant="outline" onClick={() => input.current?.click()}>
          <Images className="size-4" aria-hidden />
          Toplu fotoğraf yükle
        </Button>
        <input
          ref={input}
          type="file"
          multiple
          accept={IMAGE_ACCEPT}
          className="hidden"
          onChange={(e) => {
            const list = [...(e.target.files ?? [])];
            if (list.length) setFiles(list);
            e.target.value = "";
          }}
        />
      </div>
      {files && <BulkPhotoDialog menuId={menuId} items={items} files={files} onClose={() => setFiles(null)} />}
    </div>
  );
}

type RowState = "idle" | "uploading" | "done" | "error";

function BulkPhotoDialog({ menuId, items, files, onClose }: { menuId: string; items: Item[]; files: File[]; onClose: () => void }) {
  const router = useRouter();
  const initial = useMemo(() => matchFiles(files.map((f) => f.name), items).map((m) => m?.id ?? ""), [files, items]);
  const [targets, setTargets] = useState<string[]>(initial);
  const [states, setStates] = useState<RowState[]>(() => files.map(() => "idle"));
  const [errors, setErrors] = useState<(string | null)[]>(() => files.map(() => null));
  const [running, setRunning] = useState(false);
  const previews = useMemo(() => files.map((f) => URL.createObjectURL(f)), [files]);
  const tooBig = files.map((f) => f.size > MAX_BYTES);
  const chosen = targets.filter(Boolean);
  const duplicate = new Set(chosen.filter((id, i) => chosen.indexOf(id) !== i));
  const ready = targets.filter((t, i) => t && !tooBig[i] && states[i] !== "done").length;
  const finished = states.every((s, i) => s === "done" || !targets[i] || tooBig[i]);

  async function start() {
    setRunning(true);
    let ok = 0;
    // Sırayla yükle: sunucuyu ve bağlantıyı boğmamak için
    for (let i = 0; i < files.length; i++) {
      if (!targets[i] || tooBig[i] || states[i] === "done") continue;
      setStates((s) => s.map((v, k) => (k === i ? "uploading" : v)));
      try {
        const res = await uploadItemPhoto(menuId, targets[i], files[i]);
        if (res.ok) ok++;
        setStates((s) => s.map((v, k) => (k === i ? (res.ok ? "done" : "error") : v)));
        setErrors((e) => e.map((v, k) => (k === i ? (res.ok ? null : res.error) : v)));
      } catch {
        setStates((s) => s.map((v, k) => (k === i ? "error" : v)));
        setErrors((e) => e.map((v, k) => (k === i ? "Sunucuya ulaşılamadı" : v)));
      }
    }
    setRunning(false);
    router.refresh();
    if (ok) toast.success(`${ok} fotoğraf yüklendi`);
  }

  return (
    <Dialog
      open
      onOpenChange={(o) => {
        if (!o && !running) {
          previews.forEach((u) => URL.revokeObjectURL(u));
          onClose();
        }
      }}
    >
      <DialogContent className="max-h-[90svh] gap-0 overflow-hidden p-0 sm:max-w-2xl">
        <DialogHeader className="border-b px-5 py-4">
          <DialogTitle>Toplu fotoğraf yükle</DialogTitle>
          <DialogDescription>
            Dosya adları ürün adlarıyla eşleştirildi (ör. &quot;adana-kebap.jpg&quot; → Adana Kebap). Yanlış ya da boş olanları düzeltin;
            ürünün eski fotoğrafı varsa yenisiyle değişir.
          </DialogDescription>
        </DialogHeader>
        <ul className="max-h-[55svh] divide-y overflow-y-auto">
          {files.map((f, i) => {
            const item = items.find((x) => x.id === targets[i]);
            return (
              <li key={i} className="flex items-center gap-3 px-5 py-2.5">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={previews[i]} alt="" className="size-12 shrink-0 rounded-md bg-muted object-cover" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs text-muted-foreground" title={f.name}>
                    {f.name}
                  </p>
                  <NativeSelect
                    aria-label={`${f.name} hangi ürünün fotoğrafı`}
                    value={targets[i]}
                    disabled={running || states[i] === "done"}
                    onChange={(e) => setTargets((t) => t.map((v, k) => (k === i ? e.target.value : v)))}
                    className="mt-1 h-8"
                  >
                    <option value="">Yükleme (atla)</option>
                    {items.map((it) => (
                      <option key={it.id} value={it.id}>
                        {it.name}
                        {it.imagePath ? " · fotoğrafı var" : ""}
                      </option>
                    ))}
                  </NativeSelect>
                  {tooBig[i] ? (
                    <p className="mt-1 text-xs text-destructive">5 MB&apos;tan büyük; yüklenmeyecek.</p>
                  ) : errors[i] ? (
                    <p className="mt-1 text-xs text-destructive">{errors[i]}</p>
                  ) : item && duplicate.has(item.id) ? (
                    <p className="mt-1 text-xs text-[#a1600e]">Bu ürün birden çok dosyaya seçildi; sonuncusu kalır.</p>
                  ) : null}
                </div>
                <span className="w-6 shrink-0" aria-live="polite">
                  {states[i] === "uploading" && <Loader2 className="size-4 animate-spin text-muted-foreground" aria-label="Yükleniyor" />}
                  {states[i] === "done" && <CheckCircle2 className="size-4 text-[#127a52]" aria-label="Yüklendi" />}
                  {states[i] === "error" && <TriangleAlert className="size-4 text-destructive" aria-label="Hata" />}
                </span>
              </li>
            );
          })}
        </ul>
        <DialogFooter className="m-0 flex-row items-center justify-between gap-3 border-t px-5 py-3 sm:justify-between">
          <span className="text-sm text-muted-foreground">
            {finished ? "Bitti." : `${ready} fotoğraf yüklenecek`}
          </span>
          <div className="flex gap-2">
            <Button variant="ghost" disabled={running} onClick={onClose}>
              {finished ? "Kapat" : "Vazgeç"}
            </Button>
            {!finished && (
              <Button disabled={running || ready === 0} onClick={start}>
                {running ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <ImagePlus className="size-4" aria-hidden />}
                {running ? "Yükleniyor…" : `${ready} fotoğrafı yükle`}
              </Button>
            )}
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
