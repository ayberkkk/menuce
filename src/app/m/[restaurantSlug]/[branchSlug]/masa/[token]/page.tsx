import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import { MenuView } from "@/components/qr-menu/menu-view";
import { OrderingProvider, TableBanner } from "@/components/qr-menu/ordering";
import { menuVarsCss } from "@/components/qr-menu/theme";
import { loadPublicMenu } from "@/server/public/cache";
import { getTableOrders, resolvePublicTable } from "@/server/services/public/table-order";
import { submitTableOrderAction, tableOrdersAction } from "./actions";

type Props = PageProps<"/m/[restaurantSlug]/[branchSlug]/masa/[token]">;

// Sipariş durumu ve masa anahtarı her istekte taze okunur
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { restaurantSlug, branchSlug } = await params;
  const menu = await loadPublicMenu(restaurantSlug, branchSlug);
  if (!menu) return { title: "Menü bulunamadı" };
  // Masa adresleri gizli anahtar taşır: arama motorlarına kapalı
  return { title: { absolute: `${menu.restaurant.name} · ${menu.branch.name}` }, robots: { index: false, follow: false } };
}

export async function generateViewport({ params }: Props): Promise<Viewport> {
  const { restaurantSlug, branchSlug } = await params;
  const menu = await loadPublicMenu(restaurantSlug, branchSlug);
  return { themeColor: menu?.restaurant.primaryColor };
}

export default async function TableMenuPage({ params }: Props) {
  const { restaurantSlug, branchSlug, token } = await params;
  const table = await resolvePublicTable(restaurantSlug, branchSlug, token);
  if (!table) notFound();
  const menu = await loadPublicMenu(restaurantSlug, branchSlug);
  if (!menu) notFound();
  const orders = table.ordering ? await getTableOrders(table) : [];

  return (
    <div className="min-h-svh bg-[var(--m-bg)]">
      <style>{menuVarsCss(menu.restaurant)}</style>
      <OrderingProvider
        address={{ r: restaurantSlug, b: branchSlug, token }}
        tableName={table.table.name}
        enabled={table.ordering}
        categories={menu.categories}
        initialOrders={orders}
        actions={{ submit: submitTableOrderAction, list: tableOrdersAction }}
      >
        <MenuView menu={menu} banner={<TableBanner />} visitSource="table" />
      </OrderingProvider>
    </div>
  );
}
