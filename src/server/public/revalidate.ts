import "server-only";
import { revalidateTag } from "next/cache";
import { PUBLIC_SLUGS_TAG, publicRestaurantTag } from "./cache";

// expire: 0 → bayat içerik hiç sunulmaz; "tükendi" gibi değişiklikler bir sonraki istekte görünür.
const NOW = { expire: 0 } as const;

/** Restoranın QR menü verisi değişti (menü, stok, ayarlar). */
export function revalidatePublicMenu(restaurantId: string) {
  revalidateTag(publicRestaurantTag(restaurantId), NOW);
}

/** Slug/aktiflik değişti veya yeni şube/restoran eklendi: adres çözümlemeleri de yenilenir. */
export function revalidatePublicAddresses(restaurantId: string) {
  revalidateTag(PUBLIC_SLUGS_TAG, NOW);
  revalidateTag(publicRestaurantTag(restaurantId), NOW);
}
