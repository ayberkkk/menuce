import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import { MapPin } from "lucide-react";
import { readableTextColor } from "@/lib/color";
import { formatKurus } from "@/lib/money";
import { cn } from "@/lib/utils";
import { loadPublicMenu } from "@/server/public/cache";
import type { PublicMenuItem } from "@/server/services/public/menu";
import { CategoryNav } from "./category-nav";

type Props = PageProps<"/m/[restaurantSlug]/[branchSlug]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { restaurantSlug, branchSlug } = await params;
  const menu = await loadPublicMenu(restaurantSlug, branchSlug);
  if (!menu) return { title: "Menü bulunamadı" };
  const title = `${menu.restaurant.name} · ${menu.branch.name} menüsü`;
  return {
    title: { absolute: title },
    description: `${menu.restaurant.name} ${menu.branch.name} şubesinin güncel menüsü ve fiyatları.`,
    openGraph: {
      title,
      images: menu.restaurant.logoPath ? [`/api/uploads/${menu.restaurant.logoPath}`] : undefined,
    },
  };
}

export async function generateViewport({ params }: Props): Promise<Viewport> {
  const { restaurantSlug, branchSlug } = await params;
  const menu = await loadPublicMenu(restaurantSlug, branchSlug);
  return { themeColor: menu?.restaurant.primaryColor };
}

export default async function PublicMenuPage({ params }: Props) {
  const { restaurantSlug, branchSlug } = await params;
  const menu = await loadPublicMenu(restaurantSlug, branchSlug);
  if (!menu) notFound();

  const { restaurant, branch, categories } = menu;
  const brandStyle = {
    "--brand": restaurant.primaryColor,
    "--brand-fg": readableTextColor(restaurant.primaryColor),
    "--accent": restaurant.accentColor,
    "--accent-fg": readableTextColor(restaurant.accentColor),
  } as React.CSSProperties;

  return (
    <div style={brandStyle} className="flex min-h-svh flex-col bg-muted/30">
      <header className="bg-[var(--brand)] text-[var(--brand-fg)]">
        <div className="mx-auto flex max-w-2xl items-center gap-4 px-4 py-6">
          {restaurant.logoPath && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={`/api/uploads/${restaurant.logoPath}`}
              alt=""
              width={64}
              height={64}
              className="size-16 shrink-0 rounded-xl bg-white object-contain p-1"
            />
          )}
          <div className="min-w-0">
            <h1 className="text-2xl leading-tight font-semibold text-balance">{restaurant.name}</h1>
            <p className="opacity-85">{branch.name}</p>
          </div>
        </div>
      </header>

      <CategoryNav categories={categories.map((c) => ({ id: c.id, name: c.name }))} />

      <main className="mx-auto w-full max-w-2xl flex-1 px-4 pt-4 pb-10">
        {categories.length === 0 ? (
          <p className="py-16 text-center text-muted-foreground">Menü hazırlanıyor. Lütfen daha sonra tekrar bakın.</p>
        ) : (
          categories.map((category, ci) => (
            <section key={category.id} id={`k-${category.id}`} className="scroll-mt-20 pt-4" aria-labelledby={`b-${category.id}`}>
              <h2 id={`b-${category.id}`} className="mb-3 text-xl font-semibold">
                {category.name}
              </h2>
              <ul className="flex flex-col gap-3">
                {category.items.map((item, ii) => (
                  <MenuItemCard key={item.id} item={item} eager={ci === 0 && ii < 3} />
                ))}
              </ul>
            </section>
          ))
        )}
      </main>

      <footer className="border-t bg-background">
        <div className="mx-auto flex max-w-2xl flex-col gap-1 px-4 py-6 text-sm text-muted-foreground">
          {branch.address && (
            <p className="flex items-start gap-1.5">
              <MapPin className="mt-0.5 size-4 shrink-0" aria-hidden />
              {branch.address}
            </p>
          )}
          <p className="mt-2 text-xs">
            Menü<span className="font-semibold">ce</span> · Menün cebinde.
          </p>
        </div>
      </footer>
    </div>
  );
}

function MenuItemCard({ item, eager }: { item: PublicMenuItem; eager: boolean }) {
  return (
    <li className={cn("flex gap-3 rounded-xl border bg-card p-3", item.soldOut && "opacity-60")}>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <h3 className="font-semibold">{item.name}</h3>
          {item.soldOut && (
            <span className="rounded-full bg-foreground px-2 py-0.5 text-xs font-medium text-background">Tükendi</span>
          )}
        </div>
        {item.description && <p className="text-sm text-muted-foreground">{item.description}</p>}
        {item.tags.length > 0 && (
          <ul className="flex flex-wrap gap-1.5" aria-label="Etiketler">
            {item.tags.map((t) => (
              <li key={t} className="rounded-full bg-[var(--accent)] px-2 py-0.5 text-xs font-medium text-[var(--accent-fg)]">
                {t}
              </li>
            ))}
          </ul>
        )}
        {item.allergens.length > 0 && (
          <p className="text-xs text-muted-foreground">
            <span className="font-medium">Alerjen:</span> {item.allergens.join(", ")}
          </p>
        )}
        <p className={cn("mt-auto pt-1 font-semibold tabular-nums", item.soldOut && "line-through")}>
          {formatKurus(item.priceKurus)}
        </p>
      </div>
      {item.imagePath && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={`/api/uploads/${item.imagePath}`}
          alt={item.name}
          width={112}
          height={112}
          loading={eager ? "eager" : "lazy"}
          decoding="async"
          className="size-28 shrink-0 self-start rounded-lg bg-muted object-cover"
        />
      )}
    </li>
  );
}
