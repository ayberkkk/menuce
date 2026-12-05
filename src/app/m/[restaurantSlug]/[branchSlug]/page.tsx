import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import { MenuView } from "@/components/qr-menu/menu-view";
import { menuVarsCss } from "@/components/qr-menu/theme";
import { loadPublicMenu } from "@/server/public/cache";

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
      images: menu.restaurant.coverPath
        ? [`/api/uploads/${menu.restaurant.coverPath}`]
        : menu.restaurant.logoPath
          ? [`/api/uploads/${menu.restaurant.logoPath}`]
          : undefined,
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

  return (
    <div className="min-h-svh bg-[var(--m-bg)]">
      {/* Tema değişkenleri :root'a da yazılır; alttan açılan ürün paneli (portal) da kullanabilsin */}
      <style>{menuVarsCss(menu.restaurant)}</style>
      <MenuView menu={menu} />
    </div>
  );
}
