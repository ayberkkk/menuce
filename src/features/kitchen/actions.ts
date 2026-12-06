"use server";

import { revalidatePath } from "next/cache";
import { runAction } from "@/server/action";
import { requireTenant } from "@/server/auth/session";
import * as kitchen from "@/server/services/kitchen";

/** Mutfak fişinin durumu (mutfak: hazırlanıyor/hazır, garson: servis edildi). Yetki serviste. */
export async function setKitchenStatusAction(input: Parameters<typeof kitchen.setKitchenStatus>[1]) {
  const ctx = await requireTenant();
  return runAction(async () => {
    const res = await kitchen.setKitchenStatus(ctx, input);
    revalidatePath("/sube", "layout");
    return res;
  });
}
