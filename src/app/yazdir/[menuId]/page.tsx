import type { Metadata } from "next";
import { isMenuLanguage, readTranslations } from "@/lib/menu-languages";
import { requireRestaurantAdmin } from "@/server/auth/session";
import { orNotFound } from "@/server/page";
import { getMenuForEditor } from "@/server/services/menu";
import { getRestaurantSettings } from "@/server/services/restaurant";
import { PrintMenu, type PrintCategory } from "./print-menu";

export const metadata: Metadata = { title: "Menüyü yazdır", robots: { index: false, follow: false } };

/**
 * Yazdırılabilir menü (A4/A3, PDF olarak kaydedilebilir). Panel düzeninin dışındadır: kenar çubuğu
 * ve başlık çıktıya girmez. Yalnızca menüde görünen kategori/ürünler basılır.
 */
export default async function PrintMenuPage({ params }: PageProps<"/yazdir/[menuId]">) {
  const { menuId } = await params;
  const ctx = await requireRestaurantAdmin();
  const menu = await orNotFound(getMenuForEditor(ctx, menuId));
  const restaurant = await getRestaurantSettings(ctx);

  const categories: PrintCategory[] = menu.categories
    .filter((c) => c.isVisible)
    .map((c) => ({
      id: c.id,
      name: c.name,
      translations: readTranslations(c.translations),
      items: c.items
        // "Yalnızca fırsat saatinde" satılan ürün basılı menüde her saat geçerli görünmesin
        .filter((i) => i.isVisible && !i.campaignOnly)
        .map((i) => ({
          id: i.id,
          name: i.name,
          description: i.description,
          priceKurus: i.priceKurus,
          allergens: i.allergens,
          tags: i.tags,
          translations: readTranslations(i.translations),
          campaignLabel: i.campaignLabel,
          campaignPriceKurus: i.campaignPriceKurus,
          campaignDays: i.campaignDays,
          campaignStart: i.campaignStart,
          campaignEnd: i.campaignEnd,
        })),
    }))
    .filter((c) => c.items.length > 0);

  return (
    <PrintMenu
      menuId={menu.id}
      restaurant={{ name: restaurant.name, logoPath: restaurant.logoPath, primaryColor: restaurant.primaryColor }}
      languages={restaurant.menuLanguages.filter(isMenuLanguage)}
      categories={categories}
    />
  );
}
