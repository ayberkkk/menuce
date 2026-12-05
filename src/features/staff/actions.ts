"use server";

import { revalidatePath } from "next/cache";
import { runAction } from "@/server/action";
import { requireRestaurantAdmin } from "@/server/auth/session";
import * as staff from "@/server/services/staff";

export async function createStaffAction(input: Parameters<typeof staff.createStaff>[1]) {
  const ctx = await requireRestaurantAdmin();
  return runAction(async () => {
    const u = await staff.createStaff(ctx, input);
    revalidatePath("/panel/personel");
    return { id: u.id };
  });
}

export async function updateStaffAction(userId: string, input: Parameters<typeof staff.updateStaff>[2]) {
  const ctx = await requireRestaurantAdmin();
  return runAction(async () => {
    await staff.updateStaff(ctx, userId, input);
    revalidatePath("/panel/personel", "layout");
  });
}

export async function setStaffActiveAction(userId: string, isActive: boolean) {
  const ctx = await requireRestaurantAdmin();
  return runAction(async () => {
    await staff.setStaffActive(ctx, userId, isActive);
    revalidatePath("/panel/personel", "layout");
  });
}

export async function resetStaffPasswordAction(userId: string, password: string) {
  const ctx = await requireRestaurantAdmin();
  return runAction(async () => {
    await staff.resetStaffPassword(ctx, userId, password);
  });
}
