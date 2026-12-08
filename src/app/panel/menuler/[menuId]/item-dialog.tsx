"use client";

import { useRef, useState } from "react";
import { ImagePlus, Loader2, Sparkles, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Field } from "@/components/app/field";
import { NativeSelect } from "@/components/app/native-select";
import { ConfirmAction } from "@/components/app/confirm-action";
import { useServerAction } from "@/hooks/use-server-action";
import { hhmmToMinutes, minutesToHHMM } from "@/lib/campaign";
import { kurusToInput, parseLiraToKurus } from "@/lib/money";
import { ALLERGENS, SUGGESTED_TAGS } from "@/lib/schemas";
import { cn } from "@/lib/utils";
import {
  createMenuItemAction,
  deleteMenuItemAction,
  moveMenuItemAction,
  setMenuItemImageAction,
  updateMenuItemAction,
} from "@/features/menu/actions";
import { suggestDescriptionAction } from "@/features/menu/ai-actions";
import type { MenuEditorData } from "@/server/services/menu";

type Item = MenuEditorData["categories"][number]["items"][number];
type Allergen = (typeof ALLERGENS)[number];

const WEEK = [
  { d: 1, label: "Pzt" },
  { d: 2, label: "Sal" },
  { d: 3, label: "Çar" },
  { d: 4, label: "Per" },
  { d: 5, label: "Cum" },
  { d: 6, label: "Cmt" },
  { d: 7, label: "Paz" },
];

export function ItemDialog({
  ai = false,
  menuId,
  categories,
  categoryId,
  item,
  open,
  onOpenChange,
}: {
  ai?: boolean;
  menuId: string;
  categories: { id: string; name: string }[];
  categoryId: string;
  item: Item | null; // null → yeni ürün
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{item ? "Ürünü düzenle" : "Yeni ürün"}</DialogTitle>
        </DialogHeader>
        {open && (
          <ItemForm
            key={item?.id ?? "new"}
            ai={ai}
            menuId={menuId}
            categories={categories}
            categoryId={categoryId}
            item={item}
            onDone={() => onOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function ItemForm({
  ai,
  menuId,
  categories,
  categoryId,
  item,
  onDone,
}: {
  ai: boolean;
  menuId: string;
  categories: { id: string; name: string }[];
  categoryId: string;
  item: Item | null;
  onDone: () => void;
}) {
  const { pending, run } = useServerAction();
  const [name, setName] = useState(item?.name ?? "");
  const [description, setDescription] = useState(item?.description ?? "");
  const [price, setPrice] = useState(item ? kurusToInput(item.priceKurus) : "");
  const [allergens, setAllergens] = useState<Allergen[]>((item?.allergens as Allergen[]) ?? []);
  const [tags, setTags] = useState<string[]>(item?.tags ?? []);
  const [customTag, setCustomTag] = useState("");
  const [isVisible, setIsVisible] = useState(item?.isVisible ?? true);
  const [targetCategory, setTargetCategory] = useState(categoryId);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const writer = useServerAction();
  // Saatli fırsat
  const [campaignOn, setCampaignOn] = useState(item ? item.campaignStart !== null : false);
  const [campaignLabel, setCampaignLabel] = useState(item?.campaignLabel ?? "");
  const [campaignPrice, setCampaignPrice] = useState(item?.campaignPriceKurus != null ? kurusToInput(item.campaignPriceKurus) : "");
  const [campaignDays, setCampaignDays] = useState<number[]>(item?.campaignDays ?? []);
  const [campaignStart, setCampaignStart] = useState(item?.campaignStart != null ? minutesToHHMM(item.campaignStart) : "17:00");
  const [campaignEnd, setCampaignEnd] = useState(item?.campaignEnd != null ? minutesToHHMM(item.campaignEnd) : "19:00");
  const [campaignOnly, setCampaignOnly] = useState(item?.campaignOnly ?? false);

  function writeWithAi() {
    const categoryName = categories.find((c) => c.id === targetCategory)?.name;
    writer.run(() => suggestDescriptionAction({ name, category: categoryName, tags, current: description || undefined }), {
      onSuccess: (text) => setDescription(text),
    });
  }

  function toggle<T>(list: T[], value: T) {
    return list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const priceKurus = parseLiraToKurus(price);
    if (priceKurus === null) {
      setErrors({ priceKurus: "Geçerli bir fiyat girin (ör. 125,50)" });
      return;
    }
    const allTags = customTag.trim() ? [...new Set([...tags, customTag.trim().toLocaleLowerCase("tr")])] : tags;
    let campaign = {
      campaignLabel: null as string | null,
      campaignPriceKurus: null as number | null,
      campaignDays: [] as number[],
      campaignStart: null as number | null,
      campaignEnd: null as number | null,
      campaignOnly: false,
    };
    if (campaignOn) {
      const start = hhmmToMinutes(campaignStart);
      const end = hhmmToMinutes(campaignEnd);
      if (start === null || end === null) {
        setErrors({ campaignStart: "Saatleri SS:DD biçiminde girin (ör. 17:00)" });
        return;
      }
      let cp: number | null = null;
      if (campaignPrice.trim()) {
        cp = parseLiraToKurus(campaignPrice);
        if (cp === null) {
          setErrors({ campaignPriceKurus: "Geçerli bir fiyat girin" });
          return;
        }
      }
      if (cp === null && !campaignOnly) {
        setErrors({ campaignPriceKurus: "Fırsat fiyatı girin ya da \"yalnızca bu saatlerde satılır\"ı işaretleyin" });
        return;
      }
      campaign = {
        campaignLabel: campaignLabel.trim() || null,
        campaignPriceKurus: cp,
        campaignDays: campaignDays.length === 7 ? [] : campaignDays,
        campaignStart: start,
        campaignEnd: end,
        campaignOnly,
      };
    }
    const data = { name, description, priceKurus, allergens, tags: allTags, isVisible, ...campaign };
    setErrors({});
    run<unknown>(
      async () => {
        if (!item) return createMenuItemAction(menuId, { ...data, categoryId });
        const res = await updateMenuItemAction(menuId, item.id, data);
        if (res.ok && targetCategory !== categoryId) return moveMenuItemAction(menuId, item.id, targetCategory);
        return res;
      },
      {
        success: item ? "Ürün güncellendi" : "Ürün eklendi",
        onSuccess: onDone,
        onError: (r) => setErrors(r.fieldErrors ?? {}),
      },
    );
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <Field label="Ürün adı" htmlFor="item-name" error={errors.name}>
        <Input id="item-name" value={name} onChange={(e) => setName(e.target.value)} required maxLength={100} autoFocus />
      </Field>
      <Field label="Açıklama" htmlFor="item-desc" error={errors.description}>
        <Textarea
          id="item-desc"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          maxLength={500}
          rows={2}
        />
        {ai && (
          <div className="flex items-center gap-2">
            <Button type="button" variant="outline" size="sm" onClick={writeWithAi} disabled={writer.pending || !name.trim()}>
              {writer.pending ? <Loader2 className="animate-spin" /> : <Sparkles />}
              {description ? "Yapay zekâ ile yeniden yaz" : "Yapay zekâ ile yaz"}
            </Button>
            <span className="text-xs text-muted-foreground">Öneriyi düzenleyip kaydedin; içeriği kontrol etmeyi unutmayın.</span>
          </div>
        )}
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Fiyat (₺)" htmlFor="item-price" error={errors.priceKurus}>
          <Input
            id="item-price"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            inputMode="decimal"
            placeholder="125,50"
            required
          />
        </Field>
        {item && (
          <Field label="Kategori" htmlFor="item-cat">
            <NativeSelect id="item-cat" value={targetCategory} onChange={(e) => setTargetCategory(e.target.value)}>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </NativeSelect>
          </Field>
        )}
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-medium">Alerjenler</legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {ALLERGENS.map((a) => (
            <label key={a} className="flex items-center gap-2 text-sm capitalize">
              <Checkbox checked={allergens.includes(a)} onCheckedChange={() => setAllergens((l) => toggle(l, a))} />
              {a}
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-medium">Etiketler</legend>
        <div className="flex flex-wrap gap-2">
          {[...new Set([...SUGGESTED_TAGS, ...tags])].map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTags((l) => toggle(l, t))}
              className={cn(
                "rounded-full border px-3 py-1 text-sm transition",
                tags.includes(t) ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted",
              )}
            >
              {t}
            </button>
          ))}
        </div>
        <Input
          value={customTag}
          onChange={(e) => setCustomTag(e.target.value)}
          placeholder="Başka bir etiket yazın (isteğe bağlı)"
          maxLength={30}
        />
      </fieldset>

      <fieldset className="flex flex-col gap-3 rounded-lg border p-3">
        <label className="flex items-center justify-between gap-3">
          <span>
            <span className="block text-sm font-medium">Saatli fırsat</span>
            <span className="block text-sm text-muted-foreground">Belirli gün ve saatlerde indirimli fiyat ya da yalnızca o saatlerde satış (ör. happy hour)</span>
          </span>
          <Switch checked={campaignOn} onCheckedChange={setCampaignOn} />
        </label>
        {campaignOn && (
          <>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Fırsat adı (isteğe bağlı)" htmlFor="c-label" error={errors.campaignLabel}>
                <Input id="c-label" value={campaignLabel} onChange={(e) => setCampaignLabel(e.target.value)} maxLength={40} placeholder="Happy hour" />
              </Field>
              <Field label="Fırsat fiyatı (₺)" htmlFor="c-price" error={errors.campaignPriceKurus} hint="Boş bırakılırsa fiyat değişmez">
                <Input id="c-price" value={campaignPrice} onChange={(e) => setCampaignPrice(e.target.value)} inputMode="decimal" placeholder="99,90" />
              </Field>
              <Field label="Başlangıç" htmlFor="c-start" error={errors.campaignStart}>
                <Input id="c-start" type="time" value={campaignStart} onChange={(e) => setCampaignStart(e.target.value)} required />
              </Field>
              <Field label="Bitiş" htmlFor="c-end" error={errors.campaignEnd} hint="Gece yarısını geçebilir (ör. 22:00–02:00)">
                <Input id="c-end" type="time" value={campaignEnd} onChange={(e) => setCampaignEnd(e.target.value)} required />
              </Field>
            </div>
            <div className="flex flex-col gap-1.5">
              <span className="text-sm font-medium">Günler</span>
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Fırsat günleri">
                {WEEK.map((w) => (
                  <button
                    key={w.d}
                    type="button"
                    aria-pressed={campaignDays.includes(w.d)}
                    onClick={() => setCampaignDays((l) => toggle(l, w.d))}
                    className={cn(
                      "h-9 min-w-11 rounded-full border px-3 text-sm transition",
                      campaignDays.includes(w.d) ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted",
                    )}
                  >
                    {w.label}
                  </button>
                ))}
              </div>
              <span className="text-xs text-muted-foreground">Hiçbiri seçilmezse her gün geçerlidir. Saatler Türkiye saatidir.</span>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <Checkbox checked={campaignOnly} onCheckedChange={(v) => setCampaignOnly(!!v)} />
              Yalnızca bu saatlerde satılır (diğer saatlerde menüde görünmez)
            </label>
          </>
        )}
      </fieldset>

      <label className="flex items-center justify-between gap-3 rounded-lg border p-3">
        <span>
          <span className="block text-sm font-medium">Menüde göster</span>
          <span className="block text-sm text-muted-foreground">Kapalıysa bu menüyü kullanan hiçbir şubede görünmez</span>
        </span>
        <Switch checked={isVisible} onCheckedChange={setIsVisible} />
      </label>

      {item ? (
        <ImageSection menuId={menuId} item={item} />
      ) : (
        <p className="text-sm text-muted-foreground">Görseli ürünü kaydettikten sonra ekleyebilirsiniz.</p>
      )}

      <DialogFooter className="gap-2 sm:justify-between">
        {item ? (
          <ConfirmAction
            title={`"${item.name}" silinsin mi?`}
            description="Ürün bu menüyü kullanan tüm şubelerden kalkar. Geçmiş siparişler ve raporlar etkilenmez."
            confirmLabel="Sil"
            destructive
            pending={pending}
            onConfirm={() =>
              run(() => deleteMenuItemAction(menuId, item.id), { success: "Ürün silindi", onSuccess: onDone })
            }
            trigger={(open) => (
              <Button type="button" variant="destructive" onClick={open} disabled={pending}>
                <Trash2 />
                Sil
              </Button>
            )}
          />
        ) : (
          <span />
        )}
        <Button type="submit" size="lg" disabled={pending}>
          {pending ? "Kaydediliyor…" : "Kaydet"}
        </Button>
      </DialogFooter>
    </form>
  );
}

function ImageSection({ menuId, item }: { menuId: string; item: Item }) {
  const { pending, run } = useServerAction();
  const input = useRef<HTMLInputElement>(null);

  function upload(file: File | null) {
    const fd = new FormData();
    if (file) fd.set("file", file);
    run(() => setMenuItemImageAction(menuId, item.id, fd), {
      success: file ? "Görsel yüklendi" : "Görsel kaldırıldı",
    });
  }

  return (
    <div className="flex items-center gap-4 rounded-lg border p-3">
      <div className="flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-md bg-muted">
        {item.imagePath ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={`/api/uploads/${item.imagePath}`} alt="" className="size-full object-cover" />
        ) : (
          <ImagePlus className="size-6 text-muted-foreground" />
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        <input
          ref={input}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/avif,image/heic,image/heif"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) upload(f);
            e.target.value = "";
          }}
        />
        <Button type="button" variant="outline" disabled={pending} onClick={() => input.current?.click()}>
          {pending ? "Yükleniyor…" : item.imagePath ? "Görseli değiştir" : "Görsel yükle"}
        </Button>
        {item.imagePath && (
          <Button type="button" variant="ghost" disabled={pending} onClick={() => upload(null)}>
            Kaldır
          </Button>
        )}
        <p className="w-full text-xs text-muted-foreground">JPG, PNG, WebP veya HEIC · en fazla 5 MB</p>
      </div>
    </div>
  );
}
