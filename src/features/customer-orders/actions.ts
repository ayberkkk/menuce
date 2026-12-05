"use server";

import { revalidatePath } from "next/cache";
import { runAction } from "@/server/action";
import { requireTenant } from "@/server/auth/session";
import * as customerOrders from "@/server/services/customer-orders";

/** Müşterinin masa QR'ından gönderdiği istekler: garson onaylar/reddeder. Yetki serviste. */
const refresh = () => revalidatePath("/sube", "layout");

export async function acceptCustomerOrderAction(customerOrderId: string) {
  const ctx = await requireTenant();
  return runAction(async () => {
    const res = await customerOrders.acceptCustomerOrder(ctx, customerOrderId);
    refresh();
    return res;
  });
}

export async function rejectCustomerOrderAction(input: Parameters<typeof customerOrders.rejectCustomerOrder>[1]) {
  const ctx = await requireTenant();
  return runAction(async () => {
    await customerOrders.rejectCustomerOrder(ctx, input);
    refresh();
  });
}
