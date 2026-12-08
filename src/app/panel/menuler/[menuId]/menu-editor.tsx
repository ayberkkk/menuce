"use client";

import { useOptimistic, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Eye, EyeOff, ImagePlus, Loader2, Pencil, Plus, Trash2, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { ConfirmAction } from "@/components/app/confirm-action";
import { DragHandle, SortableList } from "@/components/app/sortable";
import { EmptyState } from "@/components/app/page-header";
import { useServerAction } from "@/hooks/use-server-action";
import { describeCampaignWindow, hasCampaign } from "@/lib/campaign";
import { formatKurus } from "@/lib/money";
import { cn } from "@/lib/utils";
import {
  createCategoryAction,
  deleteCategoryAction,
  setCategoryImageAction,
  reorderCategoriesAction,
  reorderMenuItemsAction,
  updateCategoryAction,
  updateMenuItemAction,
} from "@/features/menu/actions";
import type { MenuEditorData } from "@/server/services/menu";
import { ItemDialog } from "./item-dialog";
import { IMAGE_ACCEPT, PhotoToolbar, uploadItemPhoto } from "./photo-tools";

type Category = MenuEditorData["categories"][number];
type Item = Category["items"][number];

function applyOrder<T extends { id: string }>(list: T[], ids: string[]): T[] {
  const byId = new Map(list.map((x) => [x.id, x]));
  return ids.map((id) => byId.get(id)).filter((x): x is T => !!x);
}

/** Sıralamayı anında gösterir, sunucuya kaydeder; hata olursa sunucudaki sıraya döner. */
function useOptimisticOrder<T extends { id: string }>(
  list: T[],
  save: (ids: string[]) => Promise<{ ok: boolean; error?: string }>,
) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [optimistic, setOptimistic] = useOptimistic(list, (current: T[], ids: string[]) => applyOrder(current, ids));
  function reorder(ids: string[]) {
    startTransition(async () => {
      setOptimistic(ids);
      const res = await save(ids);
      if (!res.ok) {
        toast.error(res.error ?? "Sıralama kaydedilemedi");
        router.refresh();
      }
    });
  }
  return { items: optimistic, reorder, isPending };
}

export function MenuEditor({ menu, ai = false }: { menu: MenuEditorData; ai?: boolean }) {
  const categories = useOptimisticOrder(menu.categories, (ids) => reorderCategoriesAction(menu.id, ids));
  // Pencere yalnızca kimlikleri tutar; ürün verisi her render'da güncel menüden okunur
  // (görsel yüklenince/kaydedilince pencere de güncellenir).
  const [dialog, setDialog] = useState<{ categoryId: string; itemId: string | null } | null>(null);
  const categoryOptions = menu.categories.map((c) => ({ id: c.id, name: c.name }));
  const dialogItem = dialog?.itemId
    ? (menu.categories.flatMap((c) => c.items).find((i) => i.id === dialog.itemId) ?? null)
    : null;

  const allItems = menu.categories.flatMap((c) => c.items);
  const [onlyMissing, setOnlyMissing] = useState(false);
  // Hepsinin fotoğrafı yüklenince süzgeç kendiliğinden kapanır
  const filtering = onlyMissing && allItems.some((i) => !i.imagePath);

  return (
    <div className="flex flex-col gap-4">
      {categories.items.length === 0 && <EmptyState>Bu menüde henüz kategori yok. Aşağıdan ilk kategoriyi ekleyin.</EmptyState>}
      <PhotoToolbar menuId={menu.id} items={allItems} onlyMissing={filtering} onOnlyMissing={setOnlyMissing} />
      {filtering ? (
        // Süzgeç açıkken sıralama kapalı: alt küme sıralanamaz
        <div className="flex flex-col gap-4">
          {menu.categories
            .filter((c) => c.items.some((i) => !i.imagePath))
            .map((c) => (
              <section key={c.id} className="rounded-xl border bg-card">
                <header className="border-b px-4 py-3 text-lg font-semibold">{c.name}</header>
                <div className="flex flex-col divide-y">
                  {c.items
                    .filter((i) => !i.imagePath)
                    .map((item) => (
                      <ItemRow key={item.id} menuId={menu.id} item={item} sortable={false} onEdit={() => setDialog({ categoryId: c.id, itemId: item.id })} />
                    ))}
                </div>
              </section>
            ))}
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <SortableList items={categories.items} onReorder={categories.reorder}>
            {(category) => (
              <CategoryCard
                menuId={menu.id}
                category={category}
                onAddItem={() => setDialog({ categoryId: category.id, itemId: null })}
                onEditItem={(item) => setDialog({ categoryId: category.id, itemId: item.id })}
              />
            )}
          </SortableList>
        </div>
      )}
      <AddCategory menuId={menu.id} />
      <ItemDialog
        ai={ai}
        menuId={menu.id}
        categories={categoryOptions}
        categoryId={dialog?.categoryId ?? ""}
        item={dialogItem}
        open={dialog !== null && (dialog.itemId === null || dialogItem !== null)}
        onOpenChange={(o) => !o && setDialog(null)}
      />
    </div>
  );
}

function CategoryCard({
  menuId,
  category,
  onAddItem,
  onEditItem,
}: {
  menuId: string;
  category: Category;
  onAddItem: () => void;
  onEditItem: (item: Item) => void;
}) {
  const { pending, run } = useServerAction();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(category.name);
  const items = useOptimisticOrder(category.items, (ids) => reorderMenuItemsAction(menuId, category.id, ids));

  function saveName(e: React.FormEvent) {
    e.preventDefault();
    run(() => updateCategoryAction(menuId, category.id, { name }), { onSuccess: () => setEditing(false) });
  }

  return (
    <section className={cn("rounded-xl border bg-card", !category.isVisible && "opacity-70")}>
      <header className="flex items-center gap-1 border-b p-2">
        <DragHandle label={`${category.name} kategorisini sırala`} />
        {editing ? (
          <form onSubmit={saveName} className="flex flex-1 gap-2">
            <Input value={name} onChange={(e) => setName(e.target.value)} autoFocus maxLength={60} />
            <Button type="submit" disabled={pending}>
              Kaydet
            </Button>
            <Button type="button" variant="ghost" onClick={() => (setEditing(false), setName(category.name))}>
              Vazgeç
            </Button>
          </form>
        ) : (
          <>
            <CategoryImageButton menuId={menuId} categoryId={category.id} name={category.name} imagePath={category.imagePath} />
            <h2 className="flex-1 truncate text-lg font-semibold">
              {category.name}
              {!category.isVisible && (
                <Badge variant="secondary" className="ml-2 align-middle">
                  Gizli
                </Badge>
              )}
            </h2>
            <Button variant="ghost" size="icon-lg" aria-label="Kategori adını düzenle" onClick={() => setEditing(true)}>
              <Pencil />
            </Button>
            <Button
              variant="ghost"
              size="icon-lg"
              aria-label={category.isVisible ? "Kategoriyi gizle" : "Kategoriyi göster"}
              disabled={pending}
              onClick={() =>
                run(() => updateCategoryAction(menuId, category.id, { isVisible: !category.isVisible }), {
                  success: category.isVisible ? "Kategori gizlendi" : "Kategori gösteriliyor",
                })
              }
            >
              {category.isVisible ? <Eye /> : <EyeOff />}
            </Button>
            <ConfirmAction
              title={`"${category.name}" silinsin mi?`}
              description={`Kategorideki ${category.items.length} ürün de silinir. Bu menüyü kullanan tüm şubeler etkilenir.`}
              confirmLabel="Sil"
              destructive
              pending={pending}
              onConfirm={() => run(() => deleteCategoryAction(menuId, category.id), { success: "Kategori silindi" })}
              trigger={(open) => (
                <Button variant="ghost" size="icon-lg" aria-label="Kategoriyi sil" onClick={open}>
                  <Trash2 />
                </Button>
              )}
            />
          </>
        )}
      </header>
      <div className="flex flex-col divide-y">
        <SortableList items={items.items} onReorder={items.reorder}>
          {(item) => <ItemRow menuId={menuId} item={item} onEdit={() => onEditItem(item)} />}
        </SortableList>
      </div>
      <div className="p-2">
        <Button variant="ghost" className="w-full justify-start" size="lg" onClick={onAddItem}>
          <Plus />
          Ürün ekle
        </Button>
      </div>
    </section>
  );
}

function ItemRow({ menuId, item, onEdit, sortable = true }: { menuId: string; item: Item; onEdit: () => void; sortable?: boolean }) {
  const { pending, run } = useServerAction();
  const [over, setOver] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const upload = (file: File) => run(() => uploadItemPhoto(menuId, item.id, file), { success: `${item.name}: fotoğraf yüklendi` });

  return (
    <div
      className={cn("flex items-center gap-2 bg-card px-2 py-1.5", !item.isVisible && "opacity-60", over && "bg-iris-soft ring-2 ring-iris ring-inset")}
      // Fotoğrafı satırın üstüne sürükleyip bırakmak da yükler
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes("Files")) {
          e.preventDefault();
          setOver(true);
        }
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        if (!e.dataTransfer.files.length) return;
        e.preventDefault();
        setOver(false);
        const f = [...e.dataTransfer.files].find((x) => x.type.startsWith("image/"));
        if (f) upload(f);
        else toast.error("Bir görsel dosyası bırakın");
      }}
    >
      {sortable && <DragHandle label={`${item.name} ürününü sırala`} />}
      <button
        type="button"
        onClick={() => input.current?.click()}
        disabled={pending}
        aria-label={item.imagePath ? `${item.name} fotoğrafını değiştir` : `${item.name} için fotoğraf yükle`}
        title={item.imagePath ? "Fotoğrafı değiştir (ya da yeni fotoğrafı buraya sürükleyin)" : "Fotoğraf yükle (ya da buraya sürükleyin)"}
        className={cn(
          "relative ml-1 flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-md text-muted-foreground transition-colors hover:text-iris-foreground",
          item.imagePath ? "bg-muted" : "border border-dashed border-[#cfd3da] bg-[#f6f7f9] hover:border-iris",
        )}
      >
        {item.imagePath ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={`/api/uploads/${item.imagePath}`} alt="" className="size-full object-cover" loading="lazy" />
        ) : (
          <ImagePlus className="size-5" aria-hidden />
        )}
        {pending && (
          <span className="absolute inset-0 grid place-items-center bg-white/75">
            <Loader2 className="size-4 animate-spin text-iris-foreground" aria-hidden />
          </span>
        )}
      </button>
      <input
        ref={input}
        type="file"
        accept={IMAGE_ACCEPT}
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) upload(f);
          e.target.value = "";
        }}
      />
      <button type="button" onClick={onEdit} className="flex min-w-0 flex-1 items-center gap-3 rounded-md p-1 text-left hover:bg-muted">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="truncate font-medium">{item.name}</span>
            {!item.isVisible && <Badge variant="secondary">Gizli</Badge>}
            {hasCampaign(item) && (
              <Badge variant="outline" className="border-iris text-iris-foreground" title={`Saatli fırsat: ${describeCampaignWindow(item)}`}>
                {item.campaignLabel || "Fırsat"} · {describeCampaignWindow(item)}
                {item.campaignPriceKurus !== null && ` · ${formatKurus(item.campaignPriceKurus)}`}
              </Badge>
            )}
            {item.tags.map((t) => (
              <Badge key={t} variant="outline">
                {t}
              </Badge>
            ))}
          </div>
          {item.description && <p className="truncate text-sm text-muted-foreground">{item.description}</p>}
        </div>
        <span className="shrink-0 font-medium tabular-nums">{formatKurus(item.priceKurus)}</span>
      </button>
      {/* Menüde göster/gizle: düzenleme penceresini açmadan tek dokunuş */}
      <Switch
        checked={item.isVisible}
        disabled={pending}
        aria-label={item.isVisible ? `${item.name}: menüde gösteriliyor, gizle` : `${item.name}: menüde gizli, göster`}
        title={item.isVisible ? "Aktif: menüde görünüyor" : "Pasif: menüde gizli"}
        onCheckedChange={(v) =>
          run(() => updateMenuItemAction(menuId, item.id, { isVisible: v }), {
            success: v ? `${item.name} menüde gösteriliyor` : `${item.name} menüden gizlendi`,
          })
        }
        className="mr-1 shrink-0"
      />
    </div>
  );
}

function AddCategory({ menuId }: { menuId: string }) {
  const { pending, run } = useServerAction();
  const [name, setName] = useState("");
  return (
    <form
      className="flex gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => createCategoryAction({ menuId, name }), { success: "Kategori eklendi", onSuccess: () => setName("") });
      }}
    >
      <Input
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="Yeni kategori adı (ör. Tatlılar)"
        maxLength={60}
        className="h-10"
      />
      <Button type="submit" size="lg" disabled={pending || !name.trim()}>
        <Plus />
        Kategori ekle
      </Button>
    </form>
  );
}

/** Kategori görseli: küçük kutuya tıklayınca dosya seçilir; görsel varsa köşedeki × kaldırır. */
function CategoryImageButton({ menuId, categoryId, name, imagePath }: { menuId: string; categoryId: string; name: string; imagePath: string | null }) {
  const { pending, run } = useServerAction();
  const input = useRef<HTMLInputElement>(null);
  const send = (file: File | null) => {
    const fd = new FormData();
    if (file) fd.set("file", file);
    run(() => setCategoryImageAction(menuId, categoryId, fd), { success: file ? "Kategori görseli yüklendi" : "Kategori görseli kaldırıldı" });
  };
  return (
    <span className="relative shrink-0">
      <button
        type="button"
        onClick={() => input.current?.click()}
        disabled={pending}
        aria-label={imagePath ? `${name} kategori görselini değiştir` : `${name} kategorisine görsel ekle`}
        title={imagePath ? "Kategori görselini değiştir" : "Kategori görseli ekle"}
        className={cn(
          "grid size-10 place-items-center overflow-hidden rounded-lg border text-muted-foreground transition-colors hover:border-iris hover:text-iris-foreground",
          !imagePath && "border-dashed bg-[#f6f7f9]",
        )}
      >
        {pending ? (
          <Loader2 className="size-4 animate-spin" aria-hidden />
        ) : imagePath ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={`/api/uploads/${imagePath}`} alt="" className="size-full object-cover" />
        ) : (
          <ImagePlus className="size-4" aria-hidden />
        )}
      </button>
      {imagePath && !pending && (
        <button
          type="button"
          onClick={() => send(null)}
          aria-label={`${name} kategori görselini kaldır`}
          className="absolute -top-1.5 -right-1.5 grid size-5 place-items-center rounded-full border bg-card text-muted-foreground shadow-sm hover:text-destructive"
        >
          <X className="size-3" aria-hidden />
        </button>
      )}
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/avif,image/heic,image/heif"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) send(f);
          e.target.value = "";
        }}
      />
    </span>
  );
}
