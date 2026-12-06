"use server";

import { revalidatePath } from "next/cache";
import { runAction } from "@/server/action";
import { revalidatePublicAddresses } from "@/server/public/revalidate";
import { requireSuperAdmin } from "@/server/auth/session";
import * as platform from "@/server/services/platform/restaurants";

export async function createRestaurantAction(input: Parameters<typeof platform.createRestaurant>[1]) {
  const ctx = await requireSuperAdmin();
  return runAction(async () => {
    const r = await platform.createRestaurant(ctx, input);
    revalidatePath("/platform", "layout");
    revalidatePublicAddresses(r.id);
    return { id: r.id };
  });
}

export async function setRestaurantActiveAction(restaurantId: string, isActive: boolean) {
  const ctx = await requireSuperAdmin();
  return runAction(async () => {
    await platform.setRestaurantActive(ctx, restaurantId, isActive);
    revalidatePath("/platform", "layout");
    revalidatePublicAddresses(restaurantId);
  });
}

export async function addRestaurantAdminAction(
  restaurantId: string,
  input: Parameters<typeof platform.addRestaurantAdmin>[2],
) {
  const ctx = await requireSuperAdmin();
  return runAction(async () => {
    await platform.addRestaurantAdmin(ctx, restaurantId, input);
    revalidatePath(`/platform/restoranlar/${restaurantId}`);
  });
}

export async function resetRestaurantAdminPasswordAction(restaurantId: string, userId: string, password: string) {
  const ctx = await requireSuperAdmin();
  return runAction(async () => {
    await platform.resetRestaurantAdminPassword(ctx, restaurantId, userId, password);
  });
}

export async function recordMonthlyPaymentAction(restaurantId: string) {
  const ctx = await requireSuperAdmin();
  return runAction(async () => {
    await platform.recordMonthlyPayment(ctx, restaurantId);
    revalidatePath("/platform", "layout");
    revalidatePublicAddresses(restaurantId);
  });
}
