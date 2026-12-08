import "server-only";
import { CAMPAIGN_SELECT, type CampaignFields } from "@/lib/campaign";
import { isMenuLanguage, readTranslations, type MenuLanguage, type Translations } from "@/lib/menu-languages";
import { SLUG_PATTERN } from "@/lib/slug";
import { withSystem } from "@/server/db/system";
import { withTenant } from "@/server/db/tenant";

/**
 * Herkese açık QR menü (giriş yok).
 *
 * İki adım:
 *  1. `resolvePublicBranch`: slug → (restaurantId, branchId). Restoran henüz bilinmediği için
 *     yalnızca bu adım `withSystem` ile çalışır ve sadece kimlik döndürür.
 *  2. `getPublicMenu`: menü verisi `withTenant` ile, yani RLS altında okunur. Restoran ve şube
 *     kimliği birbirine uymazsa (başka restoranın şubesi) sonuç null olur.
 *
 * Yalnızca müşteriye gösterilecek alanlar seçilir; pasif restoran/şube, gizli kategori/ürün ve
 * şubede gizlenen ürünler hiç dönmez.
 */

export interface PublicBranchRef {
  restaurantId: string;
  branchId: string;
}

export interface PublicMenuItem extends CampaignFields {
  id: string;
  name: string;
  description: string | null;
  /** Normal fiyat. Müşteriye gösterilen ve sepete giren fiyat istemcide fırsata göre hesaplanır. */
  priceKurus: number;
  imagePath: string | null;
  allergens: string[];
  tags: string[];
  soldOut: boolean;
  translations: Translations;
  /** İstemcide doldurulur: fırsat şu an geçerliyse fırsattan önceki fiyat */
  regularPriceKurus?: number;
}

export interface PublicMenuAppearance {
  name: string;
  slug: string;
  logoPath: string | null;
  coverPath: string | null;
  primaryColor: string;
  accentColor: string;
  menuTheme: "LIGHT" | "DARK" | "WARM";
  menuLayout: "LIST" | "CARDS" | "GRID";
  menuCorners: "ROUND" | "SOFT" | "SQUARE";
  welcomeText: string | null;
  instagram: string | null;
  googleReviewUrl: string | null;
  yemeksepetiUrl: string | null;
  getirUrl: string | null;
  trendyolUrl: string | null;
  /** Türkçeye ek sunulan diller */
  menuLanguages: MenuLanguage[];
}

export interface PublicBranchInfo {
  name: string;
  slug: string;
  address: string | null;
  phone: string | null;
  openingHours: string | null;
  wifiName: string | null;
  wifiPassword: string | null;
}

export interface PublicCategory {
  id: string;
  name: string;
  imagePath: string | null;
  translations: Translations;
  items: PublicMenuItem[];
}

export interface PublicMenu {
  restaurant: PublicMenuAppearance;
  branch: PublicBranchInfo;
  categories: PublicCategory[];
}

export interface PublicRestaurant {
  name: string;
  slug: string;
  logoPath: string | null;
  primaryColor: string;
  branches: { name: string; slug: string; address: string | null }[];
}

const isSlug = (s: string) => s.length <= 60 && SLUG_PATTERN.test(s);

export async function resolvePublicBranch(restaurantSlug: string, branchSlug: string): Promise<PublicBranchRef | null> {
  if (!isSlug(restaurantSlug) || !isSlug(branchSlug)) return null;
  const branch = await withSystem((db) =>
    db.branch.findFirst({
      where: { slug: branchSlug, isActive: true, restaurant: { slug: restaurantSlug, isActive: true } },
      select: { id: true, restaurantId: true },
    }),
  );
  return branch ? { restaurantId: branch.restaurantId, branchId: branch.id } : null;
}

export async function getPublicMenu(ref: PublicBranchRef): Promise<PublicMenu | null> {
  return withTenant({ restaurantId: ref.restaurantId }, async (db) => {
    const branch = await db.branch.findFirst({
      where: { id: ref.branchId, isActive: true, restaurant: { isActive: true } },
      select: {
        name: true,
        slug: true,
        address: true,
        phone: true,
        openingHours: true,
        wifiName: true,
        wifiPassword: true,
        menuId: true,
        restaurant: {
          select: {
            name: true,
            slug: true,
            logoPath: true,
            coverPath: true,
            primaryColor: true,
            accentColor: true,
            menuTheme: true,
            menuLayout: true,
            menuCorners: true,
            welcomeText: true,
            instagram: true,
            googleReviewUrl: true,
            yemeksepetiUrl: true,
            getirUrl: true,
            trendyolUrl: true,
            menuLanguages: true,
          },
        },
        overrides: { select: { menuItemId: true, availability: true } },
      },
    });
    if (!branch) return null;

    const categories = await db.category.findMany({
      where: { menuId: branch.menuId, isVisible: true },
      orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
      select: {
        id: true,
        name: true,
        imagePath: true,
        translations: true,
        items: {
          where: { isVisible: true },
          orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
          select: {
            id: true,
            name: true,
            description: true,
            priceKurus: true,
            imagePath: true,
            allergens: true,
            tags: true,
            translations: true,
            ...CAMPAIGN_SELECT,
          },
        },
      },
    });

    const availability = new Map(branch.overrides.map((o) => [o.menuItemId, o.availability]));
    return {
      restaurant: { ...branch.restaurant, menuLanguages: branch.restaurant.menuLanguages.filter(isMenuLanguage) },
      branch: {
        name: branch.name,
        slug: branch.slug,
        address: branch.address,
        phone: branch.phone,
        openingHours: branch.openingHours,
        wifiName: branch.wifiName,
        wifiPassword: branch.wifiPassword,
      },
      categories: categories
        .map((c) => ({
          id: c.id,
          name: c.name,
          imagePath: c.imagePath,
          translations: readTranslations(c.translations),
          items: c.items
            .filter((i) => availability.get(i.id) !== "HIDDEN")
            .map((i) => ({
              ...i,
              translations: readTranslations(i.translations),
              soldOut: availability.get(i.id) === "SOLD_OUT",
            })),
        }))
        .filter((c) => c.items.length > 0),
    };
  });
}

/** `/m/{restoran}` — restoranın aktif şubeleri (şube seçimi için). */
export async function getPublicRestaurant(restaurantSlug: string): Promise<PublicRestaurant | null> {
  if (!isSlug(restaurantSlug)) return null;
  const restaurant = await withSystem((db) =>
    db.restaurant.findFirst({ where: { slug: restaurantSlug, isActive: true }, select: { id: true } }),
  );
  if (!restaurant) return null;
  return withTenant({ restaurantId: restaurant.id }, async (db) => {
    const r = await db.restaurant.findUniqueOrThrow({
      where: { id: restaurant.id },
      select: {
        name: true,
        slug: true,
        logoPath: true,
        primaryColor: true,
        branches: {
          where: { isActive: true },
          orderBy: { name: "asc" },
          select: { name: true, slug: true, address: true },
        },
      },
    });
    return r;
  });
}
