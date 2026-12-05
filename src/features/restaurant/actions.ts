"use server";

import { revalidatePath } from "next/cache";
import { runAction } from "@/server/action";
import { revalidatePublicAddresses } from "@/server/public/revalidate";
import { requireRestaurantAdmin } from "@/server/auth/session";
import { ValidationError } from "@/server/errors";
import * as restaurant from "@/server/services/restaurant";
import { deleteImage, saveImage } from "@/server/storage/images";

export async function updateRestaurantSettingsAction(input: Parameters<typeof restaurant.updateRestaurantSettings>[1]) {
  const ctx = await requireRestaurantAdmin();
  return runAction(async () => {
    await restaurant.updateRestaurantSettings(ctx, input);
    revalidatePath("/", "layout");
    revalidatePublicAddresses(ctx.restaurantId);
  });
}

/** FormData: file — boşsa logo kaldırılır. */
export async function setRestaurantLogoAction(formData: FormData) {
  const ctx = await requireRestaurantAdmin();
  return runAction(async () => {
    const file = formData.get("file");
    if (file !== null && !(file instanceof File)) throw new ValidationError("Geçersiz dosya");
    const path = file && file.size > 0 ? await saveImage(ctx.restaurantId, "logo", file) : null;
    try {
      await restaurant.setRestaurantLogo(ctx, path);
    } catch (error) {
      await deleteImage(path);
      throw error;
    }
    revalidatePath("/", "layout");
    revalidatePublicAddresses(ctx.restaurantId);
  });
}
