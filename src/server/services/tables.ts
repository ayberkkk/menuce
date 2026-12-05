import "server-only";
import type { z } from "zod";
import type { TenantContext } from "@/server/auth/permissions";
import { withTenant, type TenantDb } from "@/server/db/tenant";
import { ConflictError, NotFoundError, mapUnique } from "@/server/errors";
import { id as idSchema, reorderSchema, tableBulkSchema, tableCreateSchema, tableUpdateSchema } from "@/lib/schemas";
import { assertAdmin } from "./guards";

const NAME_TAKEN = "Bu şubede aynı adlı bir masa var";

export async function listTables(ctx: TenantContext, branchId: string) {
  assertAdmin(ctx);
  return withTenant(ctx, (db) =>
    db.table.findMany({
      where: { branchId },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      select: {
        id: true,
        name: true,
        section: true,
        sortOrder: true,
        isActive: true,
        qrToken: true,
        _count: { select: { checks: { where: { status: { in: ["OPEN", "BILL_REQUESTED"] } } } } },
      },
    }),
  );
}

/** Masanın QR anahtarını yeniler: eski basılı kart artık sipariş veremez (kaybolan/çalınan kart). */
export async function regenerateTableQrToken(ctx: TenantContext, tableId: string) {
  assertAdmin(ctx);
  idSchema.parse(tableId);
  return withTenant(ctx, async (db) => {
    const rows = await db.$queryRaw<{ qrToken: string }[]>`
      UPDATE "Table" SET "qrToken" = replace(gen_random_uuid()::text, '-', '')
      WHERE id = ${tableId} AND "restaurantId" = ${ctx.restaurantId}
      RETURNING "qrToken"`;
    if (rows.length === 0) throw new NotFoundError("Masa");
    return rows[0].qrToken;
  });
}

async function nextSortOrder(db: TenantDb, branchId: string) {
  const last = await db.table.aggregate({ where: { branchId }, _max: { sortOrder: true } });
  return (last._max.sortOrder ?? -1) + 1;
}

async function assertBranch(db: TenantDb, branchId: string) {
  const branch = await db.branch.findUnique({ where: { id: branchId }, select: { id: true } });
  if (!branch) throw new NotFoundError("Şube");
}

export async function createTable(ctx: TenantContext, input: z.input<typeof tableCreateSchema>) {
  assertAdmin(ctx);
  const data = tableCreateSchema.parse(input);
  return withTenant(ctx, async (db) => {
    await assertBranch(db, data.branchId);
    return mapUnique(
      async () =>
        db.table.create({
          data: { restaurantId: ctx.restaurantId, ...data, sortOrder: await nextSortOrder(db, data.branchId) },
          select: { id: true },
        }),
      NAME_TAKEN,
    );
  });
}

/** "1-20" gibi aralıkla toplu masa ekleme. Var olan adlar atlanır. */
export async function createTablesBulk(ctx: TenantContext, input: z.input<typeof tableBulkSchema>) {
  assertAdmin(ctx);
  const data = tableBulkSchema.parse(input);
  return withTenant(ctx, async (db) => {
    await assertBranch(db, data.branchId);
    const names = Array.from({ length: data.to - data.from + 1 }, (_, i) => `${data.prefix}${data.from + i}`);
    const existing = new Set(
      (await db.table.findMany({ where: { branchId: data.branchId, name: { in: names } }, select: { name: true } })).map(
        (t) => t.name,
      ),
    );
    const start = await nextSortOrder(db, data.branchId);
    const rows = names
      .filter((n) => !existing.has(n))
      .map((name, i) => ({
        restaurantId: ctx.restaurantId,
        branchId: data.branchId,
        name,
        section: data.section,
        sortOrder: start + i,
      }));
    if (rows.length) await db.table.createMany({ data: rows });
    return { created: rows.length, skipped: existing.size };
  });
}

export async function updateTable(ctx: TenantContext, tableId: string, input: z.input<typeof tableUpdateSchema>) {
  assertAdmin(ctx);
  const data = tableUpdateSchema.parse(input);
  await withTenant(ctx, (db) =>
    mapUnique(async () => {
      if (data.isActive === false) await assertNoOpenCheck(db, tableId);
      const res = await db.table.updateMany({ where: { id: tableId }, data });
      if (res.count === 0) throw new NotFoundError("Masa");
    }, NAME_TAKEN),
  );
}

/** Geçmişi olan masa silinmez, pasife alınır (raporlar bozulmasın). */
export async function deleteTable(ctx: TenantContext, tableId: string): Promise<"deleted" | "deactivated"> {
  assertAdmin(ctx);
  return withTenant(ctx, async (db) => {
    const table = await db.table.findUnique({ where: { id: tableId }, select: { _count: { select: { checks: true } } } });
    if (!table) throw new NotFoundError("Masa");
    await assertNoOpenCheck(db, tableId);
    if (table._count.checks > 0) {
      await db.table.update({ where: { id: tableId }, data: { isActive: false } });
      return "deactivated";
    }
    await db.table.delete({ where: { id: tableId } });
    return "deleted";
  });
}

export async function reorderTables(ctx: TenantContext, input: z.input<typeof reorderSchema>) {
  assertAdmin(ctx);
  const { parentId: branchId, orderedIds } = reorderSchema.parse(input);
  await withTenant(ctx, async (db) => {
    const existing = await db.table.findMany({ where: { branchId }, select: { id: true } });
    const ids = new Set(existing.map((t) => t.id));
    if (ids.size !== orderedIds.length || orderedIds.some((id) => !ids.has(id))) {
      throw new ConflictError("Sıralama güncel değil. Sayfayı yenileyip tekrar deneyin.");
    }
    for (const [i, id] of orderedIds.entries()) {
      await db.table.updateMany({ where: { id }, data: { sortOrder: i } });
    }
  });
}

async function assertNoOpenCheck(db: TenantDb, tableId: string) {
  const open = await db.check.count({ where: { tableId, status: { in: ["OPEN", "BILL_REQUESTED"] } } });
  if (open > 0) throw new ConflictError("Masada açık hesap var");
}
