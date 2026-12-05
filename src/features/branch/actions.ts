"use server";

import { revalidatePath } from "next/cache";
import { runAction } from "@/server/action";
import { revalidatePublicAddresses } from "@/server/public/revalidate";
import { requireRestaurantAdmin, requireTenant } from "@/server/auth/session";
import * as branch from "@/server/services/branch";

type In<F extends (...a: never[]) => unknown> = Parameters<F>[1];

function revalidateBranches(restaurantId: string, branchId?: string) {
  revalidatePath("/panel", "layout");
  if (branchId) revalidatePath(`/sube/${branchId}`, "layout");
  revalidatePublicAddresses(restaurantId);
}

export async function createBranchAction(input: In<typeof branch.createBranch>) {
  const ctx = await requireRestaurantAdmin();
  return runAction(async () => {
    const b = await branch.createBranch(ctx, input);
    revalidateBranches(ctx.restaurantId);
    return { id: b.id };
  });
}

export async function updateBranchAction(branchId: string, input: Parameters<typeof branch.updateBranch>[2]) {
  const ctx = await requireRestaurantAdmin();
  return runAction(async () => {
    await branch.updateBranch(ctx, branchId, input);
    revalidateBranches(ctx.restaurantId, branchId);
  });
}

export async function updateBranchInfoAction(branchId: string, input: Parameters<typeof branch.updateBranchInfo>[2]) {
  const ctx = await requireRestaurantAdmin();
  return runAction(async () => {
    await branch.updateBranchInfo(ctx, branchId, input);
    revalidateBranches(ctx.restaurantId, branchId);
  });
}

export async function setBranchActiveAction(branchId: string, isActive: boolean) {
  const ctx = await requireRestaurantAdmin();
  return runAction(async () => {
    await branch.setBranchActive(ctx, branchId, isActive);
    revalidateBranches(ctx.restaurantId, branchId);
  });
}

export async function setBranchQrOrderingAction(branchId: string, enabled: boolean) {
  const ctx = await requireRestaurantAdmin();
  return runAction(async () => {
    await branch.setBranchQrOrdering(ctx, branchId, enabled);
    revalidateBranches(ctx.restaurantId, branchId);
  });
}

export async function makeBranchMenuOwnAction(branchId: string) {
  const ctx = await requireRestaurantAdmin();
  return runAction(async () => {
    const res = await branch.makeBranchMenuOwn(ctx, branchId);
    revalidateBranches(ctx.restaurantId, branchId);
    return res;
  });
}

export async function assignBranchMenuAction(branchId: string, menuId: string) {
  const ctx = await requireRestaurantAdmin();
  return runAction(async () => {
    await branch.assignBranchMenu(ctx, branchId, menuId);
    revalidateBranches(ctx.restaurantId, branchId);
  });
}

/** Yönetici ve şubenin garsonları kullanır; yetki servis içinde kontrol edilir. */
export async function setItemAvailabilityAction(
  branchId: string,
  menuItemId: string,
  availability: "SOLD_OUT" | "HIDDEN" | null,
) {
  const ctx = await requireTenant();
  return runAction(async () => {
    await branch.setItemAvailability(ctx, branchId, menuItemId, availability);
    revalidateBranches(ctx.restaurantId, branchId);
  });
}
