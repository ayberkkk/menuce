"use server";

import { headers } from "next/headers";
import { z } from "zod";
import { isRateLimited, recordHit } from "@/lib/rate-limit";
import { runAction, type ActionResult } from "@/server/action";
import { ConflictError, NotFoundError } from "@/server/errors";
import {
  getTableOrders,
  resolvePublicTable,
  submitTableOrder,
  type PublicOrderStatus,
} from "@/server/services/public/table-order";

const where = z.object({ r: z.string().max(60), b: z.string().max(60), token: z.string().max(64) });
type TableAddress = z.input<typeof where>;

// Aynı IP'den dakikada en fazla 10 gönderim (masa başına sınırların üstüne ek koruma)
const IP_LIMIT = 10;
const IP_WINDOW_MS = 60 * 1000;

async function clientKey() {
  const h = await headers();
  return `qr-order:${h.get("x-forwarded-for")?.split(",")[0]?.trim() || "yerel"}`;
}

/** Müşteri sepeti gönderir; istek garson onayına düşer. */
export async function submitTableOrderAction(address: TableAddress, input: unknown): Promise<ActionResult<PublicOrderStatus>> {
  return runAction(async () => {
    const { r, b, token } = where.parse(address);
    const key = await clientKey();
    if (isRateLimited(key, IP_LIMIT, IP_WINDOW_MS)) throw new ConflictError("Çok fazla deneme yapıldı. Lütfen garsonu çağırın.");
    recordHit(key);
    return submitTableOrder(r, b, token, input as never);
  });
}

/** Bu masadan verilen son siparişlerin durumu (bekleme ekranı yoklar). */
export async function tableOrdersAction(address: TableAddress): Promise<ActionResult<PublicOrderStatus[]>> {
  return runAction(async () => {
    const { r, b, token } = where.parse(address);
    const resolved = await resolvePublicTable(r, b, token);
    if (!resolved) throw new NotFoundError("Masa");
    return getTableOrders(resolved);
  });
}
