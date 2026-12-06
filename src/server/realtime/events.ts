import "server-only";

/**
 * Şube olayları. Veritabanı işlemiyle aynı transaction içinde `pg_notify` ile yayınlanır;
 * Postgres bildirimi yalnızca commit sonrası teslim eder (geri alınan işlem olay üretmez)
 * ve birden fazla uygulama kopyası çalışsa da hepsi aynı olayı alır.
 */
export const CHANNEL = "menuce_events";

export type BranchEventType =
  | "order.created"
  | "check.bill_requested"
  | "check.updated"
  | "payment.created"
  | "check.closed"
  | "availability.changed"
  | "customer_order.created"
  | "customer_order.decided"
  /** Mutfak durumu değişti (hazırlanıyor / hazır / servis edildi). `s`: siparişin yeni durumu */
  | "order.status";

export interface BranchEvent {
  t: BranchEventType;
  /** restaurantId */
  r: string;
  /** branchId */
  b: string;
  /** checkId */
  c?: string;
  /** tableId */
  m?: string;
  /** order.status olayında yeni durum */
  s?: "SENT" | "PREPARING" | "READY" | "SERVED";
}

/** Olayı yayınlar. `db`, işlemin kendi transaction istemcisi olmalıdır. */
export async function publish(
  db: { $queryRaw: (q: TemplateStringsArray, ...v: unknown[]) => PromiseLike<unknown> },
  event: BranchEvent,
): Promise<void> {
  await db.$queryRaw`SELECT pg_notify(${CHANNEL}, ${JSON.stringify(event)})::text AS ok`;
}

export function parseEvent(payload: string | undefined): BranchEvent | null {
  if (!payload) return null;
  try {
    const e = JSON.parse(payload) as Partial<BranchEvent>;
    if (typeof e.t !== "string" || typeof e.r !== "string" || typeof e.b !== "string") return null;
    return e as BranchEvent;
  } catch {
    return null;
  }
}
