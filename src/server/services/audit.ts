import "server-only";
import type { AuditAction } from "@/generated/prisma/enums";
import type { Prisma } from "@/generated/prisma/client";

export interface AuditEntry {
  action: AuditAction;
  entityType: string;
  entityId: string;
  branchId?: string | null;
  before?: Prisma.InputJsonValue;
  after?: Prisma.InputJsonValue;
  reason?: string | null;
}

/** withTenant ve withSystem istemcilerinin ikisini de kabul eden en dar arayüz. */
interface AuditWriter {
  auditLog: { create(args: { data: Prisma.AuditLogUncheckedCreateInput }): PromiseLike<unknown> };
}

/**
 * Kritik işlemi denetim kaydına yazar. İşlemle aynı transaction içinde çağrılmalı
 * (işlem geri alınırsa kayıt da geri alınır).
 */
export function writeAudit(
  db: AuditWriter,
  actor: { userId: string; restaurantId: string | null },
  entry: AuditEntry,
) {
  return db.auditLog.create({
    data: {
      restaurantId: actor.restaurantId,
      actorId: actor.userId,
      action: entry.action,
      entityType: entry.entityType,
      entityId: entry.entityId,
      branchId: entry.branchId ?? null,
      before: entry.before,
      after: entry.after,
      reason: entry.reason ?? null,
    },
  });
}
