"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Check, Clock, Phone, Wifi } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Field } from "@/components/app/field";
import { ImagePicker, fileForm } from "@/components/app/image-picker";
import { Panel, StatusBadge } from "@/components/app/page-header";
import { MenuView } from "@/components/qr-menu/menu-view";
import { CORNERS, THEMES } from "@/components/qr-menu/theme";
import { useServerAction } from "@/hooks/use-server-action";
import { setCategoryImageAction } from "@/features/menu/actions";
import { setRestaurantImageAction, updateAppearanceAction } from "@/features/restaurant/actions";
import { MENU_CORNERS, MENU_LAYOUTS, MENU_THEMES } from "@/lib/schemas";
import { instagramHandle } from "@/lib/instagram";
import { cn } from "@/lib/utils";
import type { getAppearance } from "@/server/services/restaurant";
import type { PublicMenu } from "@/server/services/public/menu";

type Data = Awaited<ReturnType<typeof getAppearance>>;
type Theme = (typeof MENU_THEMES)[number];
type Layout = (typeof MENU_LAYOUTS)[number];
type Corners = (typeof MENU_CORNERS)[number];

const upload = (p: string | null) => (p ? `/api/uploads/${p}` : null);

const LAYOUTS: Record<Layout, { label: string; hint: string }> = {
  LIST: { label: "Liste", hint: "Metin solda, küçük fotoğraf sağda. Uzun menüler için." },
  CARDS: { label: "Büyük kart", hint: "Her ürün geniş fotoğraflı bir kart. Fotoğrafı güçlü menüler için." },
  GRID: { label: "Izgara", hint: "İki sütun; fotoğraf, ad ve fiyat. Kafe ve tatlıcılar için." },
};

const PALETTE = ["#20242A", "#B4321F", "#0F766E", "#1D4ED8", "#7C3AED", "#BE185D", "#B45309", "#3F6212"];

const NO_EXTRAS = {
  translations: {},
  campaignLabel: null,
  campaignPriceKurus: null,
  campaignDays: [],
  campaignStart: null,
  campaignEnd: null,
  campaignOnly: false,
};

/** Şube veya menü yoksa önizleme bu örnek veriyle çizilir. */
const SAMPLE: PublicMenu["categories"] = [
  {
    id: "ornek-1",
    name: "Başlangıçlar",
    imagePath: null,
    translations: {},
    items: [
      { id: "o1", name: "Mercimek çorbası", description: "Limon ve kıtır ekmekle", priceKurus: 9500, imagePath: null, allergens: [], tags: ["vegan"], soldOut: false, ...NO_EXTRAS },
      { id: "o2", name: "Humus", description: "Tahin, nohut, kırmızı biber yağı", priceKurus: 11000, imagePath: null, allergens: [], tags: [], soldOut: false, ...NO_EXTRAS },
    ],
  },
  {
    id: "ornek-2",
    name: "Ana yemekler",
    imagePath: null,
    translations: {},
    items: [
      { id: "o3", name: "Izgara köfte", description: "Piyaz ve közlenmiş biberle", priceKurus: 26500, imagePath: null, allergens: [], tags: ["şefin önerisi"], soldOut: false, ...NO_EXTRAS },
      { id: "o4", name: "Tavuk şiş", description: "Lavaş ve sumaklı soğanla", priceKurus: 22000, imagePath: null, allergens: [], tags: [], soldOut: true, ...NO_EXTRAS },
    ],
  },
];

export function AppearanceEditor({ data }: { data: Data }) {
  const r = data.restaurant;
  const initial = {
    primaryColor: r.primaryColor,
    accentColor: r.accentColor,
    menuTheme: r.menuTheme as Theme,
    menuLayout: r.menuLayout as Layout,
    menuCorners: r.menuCorners as Corners,
    welcomeText: r.welcomeText ?? "",
    instagram: r.instagram ?? "",
    googleReviewUrl: r.googleReviewUrl ?? "",
    yemeksepetiUrl: r.yemeksepetiUrl ?? "",
    getirUrl: r.getirUrl ?? "",
    trendyolUrl: r.trendyolUrl ?? "",
  };
  const [form, setForm] = useState(initial);
  const [saved, setSaved] = useState(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const save = useServerAction();
  const dirty = JSON.stringify(form) !== JSON.stringify(saved);
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((f) => ({ ...f, [k]: v }));

  // Önizleme: kayıtlı menü + formdaki (henüz kaydedilmemiş) görünüm ayarları
  const previewMenu: PublicMenu = useMemo(() => {
    const base = data.preview;
    const categories = base && base.categories.length > 0 ? base.categories : SAMPLE;
    return {
      restaurant: {
        name: r.name,
        slug: r.slug,
        logoPath: r.logoPath,
        coverPath: r.coverPath,
        ...form,
        welcomeText: form.welcomeText.trim() || null,
        instagram: instagramHandle(form.instagram) || null,
        googleReviewUrl: form.googleReviewUrl.trim() || null,
        yemeksepetiUrl: form.yemeksepetiUrl.trim() || null,
        getirUrl: form.getirUrl.trim() || null,
        trendyolUrl: form.trendyolUrl.trim() || null,
        menuLanguages: base?.restaurant.menuLanguages ?? [],
      },
      branch: base?.branch ?? {
        name: "Örnek şube",
        slug: "ornek",
        address: null,
        phone: null,
        openingHours: null,
        wifiName: null,
        wifiPassword: null,
      },
      categories,
    };
  }, [data.preview, form, r]);

  const usingSample = !data.preview || data.preview.categories.length === 0;

  return (
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_404px]">
      <div className="flex min-w-0 flex-col gap-4">
        <Panel title="Logo ve kapak" description="Kapak görseli menünün en üstünde, restoran adının arkasında görünür." bodyClassName="grid gap-5 p-[18px] md:grid-cols-[auto_minmax(0,1fr)]">
          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium">Logo</span>
            <RestaurantImage kind="logo" path={r.logoPath} />
            <p className="max-w-[220px] text-xs text-muted-foreground">Kare, şeffaf arka planlı PNG en iyi sonucu verir.</p>
          </div>
          <div className="flex min-w-0 flex-col gap-2">
            <span className="text-sm font-medium">Kapak görseli</span>
            <RestaurantImage kind="cover" path={r.coverPath} />
            <p className="text-xs text-muted-foreground">Yatay fotoğraf seçin (en az 1200 px genişlik). Üzerine koyu bir geçiş eklenir, yazı okunaklı kalır.</p>
          </div>
        </Panel>

        <Panel title="Renkler" bodyClassName="grid gap-5 p-[18px] md:grid-cols-2">
          <ColorField
            label="Ana renk"
            hint="Kapak yoksa başlık bandı ve seçili kategori"
            id="c-primary"
            value={form.primaryColor}
            onChange={(v) => set("primaryColor", v)}
            error={errors.primaryColor}
          />
          <ColorField
            label="Vurgu rengi"
            hint="Ürün etiketleri (vegan, şefin önerisi …)"
            id="c-accent"
            value={form.accentColor}
            onChange={(v) => set("accentColor", v)}
            error={errors.accentColor}
          />
        </Panel>

        <Panel title="Tema ve düzen" bodyClassName="flex flex-col gap-5 p-[18px]">
          <Choice label="Tema">
            {MENU_THEMES.map((t) => (
              <Option key={t} selected={form.menuTheme === t} onSelect={() => set("menuTheme", t)} label={THEMES[t].label}>
                <span className="flex h-14 overflow-hidden rounded-[6px] border" style={{ background: THEMES[t].bg }} aria-hidden>
                  <span className="w-1/3" style={{ background: form.primaryColor }} />
                  <span className="flex flex-1 flex-col justify-center gap-1.5 px-2">
                    <i className="h-1.5 w-4/5 rounded-full" style={{ background: THEMES[t].fg }} />
                    <i className="h-1.5 w-1/2 rounded-full" style={{ background: THEMES[t].mut }} />
                  </span>
                </span>
              </Option>
            ))}
          </Choice>
          <Choice label="Ürün düzeni" hint={LAYOUTS[form.menuLayout].hint}>
            {MENU_LAYOUTS.map((l) => (
              <Option key={l} selected={form.menuLayout === l} onSelect={() => set("menuLayout", l)} label={LAYOUTS[l].label}>
                <LayoutSketch layout={l} />
              </Option>
            ))}
          </Choice>
          <Choice label="Köşeler">
            {MENU_CORNERS.map((c) => (
              <Option key={c} selected={form.menuCorners === c} onSelect={() => set("menuCorners", c)} label={CORNERS[c].label}>
                <span className="grid h-14 place-items-center" aria-hidden>
                  <span className="h-9 w-14 border-2 border-[#9aa1ab] bg-[#f6f7f9]" style={{ borderRadius: CORNERS[c].card }} />
                </span>
              </Option>
            ))}
          </Choice>
        </Panel>

        <Panel title="Karşılama ve sosyal medya" bodyClassName="grid gap-4 p-[18px]">
          <Field
            label="Karşılama yazısı"
            htmlFor="a-welcome"
            error={errors.welcomeText}
            hint={`Restoran adının altında görünür. ${form.welcomeText.length}/300`}
          >
            <Textarea
              id="a-welcome"
              value={form.welcomeText}
              onChange={(e) => set("welcomeText", e.target.value)}
              maxLength={300}
              rows={3}
              placeholder="ör. 1987'den beri odun ateşinde. Afiyet olsun!"
            />
          </Field>
          <Field label="Instagram" htmlFor="a-ig" error={errors.instagram} hint="Kullanıcı adı ya da profil bağlantısı">
            <Input id="a-ig" value={form.instagram} onChange={(e) => set("instagram", e.target.value)} placeholder="@restoraniniz" maxLength={200} />
          </Field>
        </Panel>

        <Panel
          title="Yorum ve paket servis bağlantıları"
          description="Menünün sonunda düğme olarak görünür. Boş bıraktığınız görünmez."
          bodyClassName="grid gap-4 p-[18px] md:grid-cols-2"
        >
          <Field
            label="Google yorum bağlantısı"
            htmlFor="a-google"
            error={errors.googleReviewUrl}
            hint="Google İşletme Profili → Yorum iste → bağlantıyı kopyala"
          >
            <Input id="a-google" type="url" inputMode="url" value={form.googleReviewUrl} onChange={(e) => set("googleReviewUrl", e.target.value)} placeholder="https://g.page/r/…" maxLength={500} />
          </Field>
          <Field label="Yemeksepeti" htmlFor="a-ys" error={errors.yemeksepetiUrl}>
            <Input id="a-ys" type="url" inputMode="url" value={form.yemeksepetiUrl} onChange={(e) => set("yemeksepetiUrl", e.target.value)} placeholder="https://www.yemeksepeti.com/restaurant/…" maxLength={500} />
          </Field>
          <Field label="Getir" htmlFor="a-getir" error={errors.getirUrl}>
            <Input id="a-getir" type="url" inputMode="url" value={form.getirUrl} onChange={(e) => set("getirUrl", e.target.value)} placeholder="https://getir.com/yemek/restoran/…" maxLength={500} />
          </Field>
          <Field label="Trendyol Yemek" htmlFor="a-ty" error={errors.trendyolUrl}>
            <Input id="a-ty" type="url" inputMode="url" value={form.trendyolUrl} onChange={(e) => set("trendyolUrl", e.target.value)} placeholder="https://www.trendyol.com/yemek/…" maxLength={500} />
          </Field>
        </Panel>

        <CategoryImages data={data} />
        <BranchInfo data={data} />

        {/* Kaydet çubuğu: değişiklik varken görünür kalır */}
        <div
          className={cn(
            "sticky bottom-3 z-10 flex flex-wrap items-center justify-between gap-3 rounded-[10px] border bg-card px-4 py-3 shadow-[0_10px_30px_-12px_rgba(20,22,27,.25)]",
            !dirty && "opacity-0 pointer-events-none",
          )}
          aria-hidden={!dirty}
        >
          <span className="text-sm text-muted-foreground">Kaydedilmemiş değişiklikler var.</span>
          <div className="flex gap-2">
            <Button variant="ghost" onClick={() => setForm(saved)} disabled={save.pending} tabIndex={dirty ? 0 : -1}>
              Geri al
            </Button>
            <Button
              tabIndex={dirty ? 0 : -1}
              disabled={save.pending}
              onClick={() => {
                setErrors({});
                save.run(() => updateAppearanceAction(form), {
                  success: "Görünüm kaydedildi",
                  onSuccess: () => setSaved(form),
                  onError: (res) => setErrors(res.fieldErrors ?? {}),
                });
              }}
            >
              {save.pending ? "Kaydediliyor…" : "Kaydet"}
            </Button>
          </div>
        </div>
      </div>

      <aside className="min-w-0 xl:sticky xl:top-[76px]" aria-label="QR menü önizlemesi">
        <div className="mb-2 flex items-center justify-between gap-2 px-1">
          <span className="text-sm font-semibold">Önizleme</span>
          <span className="truncate text-xs text-muted-foreground">
            {usingSample ? "Örnek ürünlerle" : `${data.previewBranch?.name} şubesinin menüsü`}
          </span>
        </div>
        <div className="mx-auto w-full max-w-[404px] rounded-[44px] bg-[#0d0d10] p-[10px] shadow-[0_30px_60px_-24px_rgba(20,20,40,.4)]">
          <div data-menu-scroll className="h-[min(760px,calc(100svh-150px))] overflow-y-auto overscroll-contain rounded-[34px] [scrollbar-width:none]">
            <MenuView menu={previewMenu} preview />
          </div>
        </div>
      </aside>
    </div>
  );
}

function RestaurantImage({ kind, path }: { kind: "logo" | "cover"; path: string | null }) {
  const { pending, run } = useServerAction();
  return (
    <ImagePicker
      label={kind === "logo" ? "Logo" : "Kapak görseli"}
      src={upload(path)}
      aspect={kind === "logo" ? "square" : "wide"}
      fit={kind === "logo" ? "contain" : "cover"}
      pending={pending}
      onFile={(file) =>
        run(() => setRestaurantImageAction(kind, fileForm(file)), {
          success: file ? (kind === "logo" ? "Logo yüklendi" : "Kapak yüklendi") : "Görsel kaldırıldı",
        })
      }
    />
  );
}

function CategoryImages({ data }: { data: Data }) {
  if (!data.previewBranch) return null;
  const menu = data.previewBranch.menu;
  return (
    <Panel
      title="Kategori görselleri"
      description={`${menu.name} menüsü · görsel kategori başlığında ve kategori çubuğunda görünür`}
      actions={
        <Button variant="outline" size="sm" nativeButton={false} render={<Link href={`/panel/menuler/${menu.id}`} />}>
          Ürün fotoğrafları
        </Button>
      }
      bodyClassName="divide-y"
    >
      {data.categories.length === 0 ? (
        <p className="p-[18px] text-sm text-muted-foreground">
          Bu menüde henüz kategori yok. <Link href={`/panel/menuler/${menu.id}`} className="font-medium text-iris-foreground hover:underline">Menüyü düzenleyin</Link>.
        </p>
      ) : (
        data.categories.map((c) => <CategoryImageRow key={c.id} menuId={menu.id} category={c} />)
      )}
    </Panel>
  );
}

function CategoryImageRow({ menuId, category }: { menuId: string; category: Data["categories"][number] }) {
  const { pending, run } = useServerAction();
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 px-[18px] py-3">
      <div className="min-w-0">
        <span className="block truncate text-sm font-semibold">{category.name}</span>
        <span className="text-xs text-muted-foreground">
          {category._count.items} ürün{!category.isVisible && " · gizli"}
        </span>
      </div>
      <ImagePicker
        label={`${category.name} görseli`}
        src={upload(category.imagePath)}
        aspect="wide"
        size="sm"
        pending={pending}
        onFile={(file) =>
          run(() => setCategoryImageAction(menuId, category.id, fileForm(file)), {
            success: file ? "Kategori görseli yüklendi" : "Görsel kaldırıldı",
          })
        }
      />
    </div>
  );
}

function BranchInfo({ data }: { data: Data }) {
  return (
    <Panel title="Şube bilgileri" description="Çalışma saatleri, telefon ve Wi-Fi her şube için ayrı girilir" bodyClassName="divide-y">
      {data.branches.length === 0 ? (
        <p className="p-[18px] text-sm text-muted-foreground">
          Henüz şube yok. <Link href="/panel/subeler" className="font-medium text-iris-foreground hover:underline">Şube ekleyin</Link>.
        </p>
      ) : (
        data.branches.map((b) => (
          <div key={b.id} className="flex flex-wrap items-center justify-between gap-3 px-[18px] py-3">
            <div className="min-w-0">
              <span className="flex items-center gap-2 text-sm font-semibold">
                {b.name}
                {!b.isActive && <StatusBadge tone="neutral">Pasif</StatusBadge>}
              </span>
              <span className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
                <Filled ok={!!b.openingHours} icon={Clock} label="Saatler" />
                <Filled ok={!!b.phone} icon={Phone} label="Telefon" />
                <Filled ok={!!b.wifiName} icon={Wifi} label="Wi-Fi" />
              </span>
            </div>
            <Button variant="outline" size="sm" nativeButton={false} render={<Link href={`/panel/subeler/${b.id}`} />}>
              Düzenle
            </Button>
          </div>
        ))
      )}
    </Panel>
  );
}

function Filled({ ok, icon: Icon, label }: { ok: boolean; icon: typeof Clock; label: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1", ok ? "text-[#127a52]" : "text-muted-foreground")}>
      {ok ? <Check className="size-3.5" aria-hidden /> : <Icon className="size-3.5" aria-hidden />}
      {label}
      <span className="sr-only">{ok ? " girildi" : " girilmedi"}</span>
    </span>
  );
}

function Choice({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 text-sm font-medium">{label}</legend>
      <div className="grid grid-cols-3 gap-2.5">{children}</div>
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </fieldset>
  );
}

function Option({ selected, onSelect, label, children }: { selected: boolean; onSelect: () => void; label: string; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className={cn(
        "flex flex-col gap-2 rounded-[10px] border bg-card p-2 text-left transition-colors hover:border-[#c9ccd3]",
        selected && "border-iris ring-2 ring-iris/30 hover:border-iris",
      )}
    >
      {children}
      <span className="flex items-center justify-between gap-1 px-0.5 text-[13px] font-medium">
        {label}
        {selected && <Check className="size-3.5 text-iris-foreground" aria-hidden />}
      </span>
    </button>
  );
}

function LayoutSketch({ layout }: { layout: Layout }) {
  const bar = "rounded-full bg-[#c9ccd3]";
  const pic = "rounded-[3px] bg-[#dcd9fb]";
  return (
    <span className="flex h-14 flex-col justify-center gap-1.5 rounded-[6px] border bg-[#fafbfc] px-2" aria-hidden>
      {layout === "LIST" &&
        [0, 1].map((i) => (
          <span key={i} className="flex items-center gap-1.5">
            <span className="flex flex-1 flex-col gap-1">
              <i className={cn(bar, "h-1.5 w-4/5")} />
              <i className={cn(bar, "h-1 w-1/2 opacity-70")} />
            </span>
            <i className={cn(pic, "size-4")} />
          </span>
        ))}
      {layout === "CARDS" && (
        <>
          <i className={cn(pic, "h-6 w-full")} />
          <i className={cn(bar, "h-1.5 w-2/3")} />
        </>
      )}
      {layout === "GRID" && (
        <span className="grid grid-cols-2 gap-1.5">
          {[0, 1].map((i) => (
            <span key={i} className="flex flex-col gap-1">
              <i className={cn(pic, "h-6")} />
              <i className={cn(bar, "h-1 w-3/4")} />
            </span>
          ))}
        </span>
      )}
    </span>
  );
}

function ColorField({
  label,
  hint,
  id,
  value,
  onChange,
  error,
}: {
  label: string;
  hint: string;
  id: string;
  value: string;
  onChange: (v: string) => void;
  error?: string;
}) {
  return (
    <Field label={label} htmlFor={id} error={error} hint={hint}>
      <div className="flex gap-2">
        <input
          type="color"
          value={/^#[0-9a-fA-F]{6}$/.test(value) ? value : "#000000"}
          onChange={(e) => onChange(e.target.value.toUpperCase())}
          className="h-[34px] w-12 shrink-0 cursor-pointer rounded-[7px] border bg-card p-1"
          aria-label={`${label} seçici`}
        />
        <Input id={id} value={value} onChange={(e) => onChange(e.target.value)} maxLength={7} className="font-mono" />
      </div>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label={`${label} için hazır renkler`}>
        {PALETTE.map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => onChange(c)}
            aria-label={c}
            aria-pressed={value.toUpperCase() === c}
            className={cn(
              "size-6 rounded-full border border-black/10 transition-transform hover:scale-110",
              value.toUpperCase() === c && "ring-2 ring-iris ring-offset-2",
            )}
            style={{ background: c }}
          />
        ))}
      </div>
    </Field>
  );
}
