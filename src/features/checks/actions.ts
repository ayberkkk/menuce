"use server";

import { revalidatePath } from "next/cache";
import { runAction } from "@/server/action";
import { requireTenant } from "@/server/auth/session";
import * as checks from "@/server/services/checks";

/**
 * Garson ve kasa işlemleri. Yetki (rol, şube, iptal/indirim yetkisi) servis katmanında
 * kontrol edilir; diğer ekranlar SSE olayıyla kendini yeniler.
 */
type In<F extends (...a: never[]) => unknown> = Parameters<F>[1];

const refresh = () => revalidatePath("/sube", "layout");

export async function sendOrderAction(input: In<typeof checks.sendOrder>) {
  const ctx = await requireTenant();
  return runAction(async () => {
    const res = await checks.sendOrder(ctx, input);
    refresh();
    return res;
  });
}

export async function setBillRequestedAction(checkId: string, requested: boolean) {
  const ctx = await requireTenant();
  return runAction(async () => {
    await checks.setBillRequested(ctx, checkId, requested);
    refresh();
  });
}

export async function voidOrderItemAction(input: In<typeof checks.voidOrderItem>) {
  const ctx = await requireTenant();
  return runAction(async () => {
    await checks.voidOrderItem(ctx, input);
    refresh();
  });
}

export async function applyDiscountAction(input: In<typeof checks.applyDiscount>) {
  const ctx = await requireTenant();
  return runAction(async () => {
    await checks.applyDiscount(ctx, input);
    refresh();
  });
}

export async function removeDiscountAction(discountId: string) {
  const ctx = await requireTenant();
  return runAction(async () => {
    await checks.removeDiscount(ctx, discountId);
    refresh();
  });
}

export async function addPaymentAction(input: In<typeof checks.addPayment>) {
  const ctx = await requireTenant();
  return runAction(async () => {
    const res = await checks.addPayment(ctx, input);
    refresh();
    return res;
  });
}

export async function closeCheckAction(checkId: string) {
  const ctx = await requireTenant();
  return runAction(async () => {
    await checks.closeCheck(ctx, checkId);
    refresh();
  });
}

export async function voidCheckAction(input: In<typeof checks.voidCheck>) {
  const ctx = await requireTenant();
  return runAction(async () => {
    await checks.voidCheck(ctx, input);
    refresh();
  });
}

export async function refundPaymentAction(input: In<typeof checks.refundPayment>) {
  const ctx = await requireTenant();
  return runAction(async () => {
    await checks.refundPayment(ctx, input);
    refresh();
  });
}
