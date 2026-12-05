"use server";

import { revalidatePath } from "next/cache";
import { runAction } from "@/server/action";
import { revalidatePublicAddresses } from "@/server/public/revalidate";
import { requireRestaurantAdmin } from "@/server/auth/session";
import { ValidationError } from "@/server/errors";
import * as restaurant from "@/server/services/restaurant";
import { deleteImage, saveImage } from "@/server/storage/images";

function revalidateRestaurant(restaurantId: string) {
  revalidatePath("/", "layout");
  revalidatePublicAddresses(restaurantId);
}

export async function updateRestaurantSettingsAction(input: Parameters<typeof restaurant.updateRestaurantSettings>[1]) {
  const ctx = await requireRestaurantAdmin();
  return runAction(async () => {
    await restaurant.updateRestaurantSettings(ctx, input);
    revalidateRestaurant(ctx.restaurantId);
  });
}

export async function updateAppearanceAction(input: Parameters<typeof restaurant.updateAppearance>[1]) {
  const ctx = await requireRestaurantAdmin();
  return runAction(async () => {
    await restaurant.updateAppearance(ctx, input);
    revalidateRestaurant(ctx.restaurantId);
  });
}

/** FormData: file — boşsa görsel kaldırılır. kind: logo | cover */
export async function setRestaurantImageAction(kind: "logo" | "cover", formData: FormData) {
  const ctx = await requireRestaurantAdmin();
  return runAction(async () => {
    if (kind !== "logo" && kind !== "cover") throw new ValidationError("Geçersiz görsel türü");
    const file = formData.get("file");
    if (file !== null && !(file instanceof File)) throw new ValidationError("Geçersiz dosya");
    const path = file && file.size > 0 ? await saveImage(ctx.restaurantId, kind, file) : null;
    try {
      await restaurant.setRestaurantImage(ctx, kind, path);
    } catch (error) {
      await deleteImage(path);
      throw error;
    }
    revalidateRestaurant(ctx.restaurantId);
  });
}
