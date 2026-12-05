import "server-only";
import { cache } from "react";
import { unstable_cache } from "next/cache";
import {
  getPublicMenu,
  getPublicRestaurant,
  resolvePublicBranch,
  type PublicBranchRef,
} from "@/server/services/public/menu";

/**
 * QR menü önbelleği. Müşteri trafiği veritabanına gitmez; yönetici bir şey değiştirince
 * ilgili etiket geçersiz kılınır (bkz. ./revalidate.ts) ve sonraki istek taze veriyi okur.
 *
 * Etiketler:
 *  - PUBLIC_SLUGS_TAG: slug → kimlik çözümlemeleri ("bulunamadı" sonuçları dahil). Slug, aktiflik
 *    veya yeni şube/restoran değişikliğinde geçersiz kılınır.
 *  - publicRestaurantTag(id): o restoranın menü verisi (menü, stok, renk, logo …).
 *
 * Güvenlik ağı olarak her kayıt en geç 1 saatte yenilenir.
 */
export const PUBLIC_SLUGS_TAG = "public:slugs";
export const publicRestaurantTag = (restaurantId: string) => `public:r:${restaurantId}`;
const FALLBACK_SECONDS = 3600;

const resolveCached = (restaurantSlug: string, branchSlug: string) =>
  unstable_cache(() => resolvePublicBranch(restaurantSlug, branchSlug), ["public-branch", restaurantSlug, branchSlug], {
    tags: [PUBLIC_SLUGS_TAG],
    revalidate: FALLBACK_SECONDS,
  })();

const menuCached = (ref: PublicBranchRef) =>
  unstable_cache(() => getPublicMenu(ref), ["public-menu", ref.restaurantId, ref.branchId], {
    tags: [publicRestaurantTag(ref.restaurantId)],
    revalidate: FALLBACK_SECONDS,
  })();

/** Aynı istekte (generateMetadata + sayfa) tek kez çalışır. */
export const loadPublicMenu = cache(async (restaurantSlug: string, branchSlug: string) => {
  const ref = await resolveCached(restaurantSlug, branchSlug);
  return ref ? menuCached(ref) : null;
});

export const loadPublicRestaurant = cache((restaurantSlug: string) =>
  unstable_cache(() => getPublicRestaurant(restaurantSlug), ["public-restaurant", restaurantSlug], {
    tags: [PUBLIC_SLUGS_TAG],
    revalidate: FALLBACK_SECONDS,
  })(),
);
