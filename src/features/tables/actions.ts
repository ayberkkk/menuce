"use server";

import { revalidatePath } from "next/cache";
import { runAction } from "@/server/action";
import { requireRestaurantAdmin } from "@/server/auth/session";
import * as tables from "@/server/services/tables";

function revalidateTables(branchId: string) {
  revalidatePath(`/panel/subeler/${branchId}`, "layout");
  revalidatePath(`/sube/${branchId}`, "layout");
}

export async function createTableAction(input: Parameters<typeof tables.createTable>[1]) {
  const ctx = await requireRestaurantAdmin();
  return runAction(async () => {
    await tables.createTable(ctx, input);
    revalidateTables(input.branchId);
  });
}

export async function createTablesBulkAction(input: Parameters<typeof tables.createTablesBulk>[1]) {
  const ctx = await requireRestaurantAdmin();
  return runAction(async () => {
    const res = await tables.createTablesBulk(ctx, input);
    revalidateTables(input.branchId);
    return res;
  });
}

export async function regenerateTableQrAction(branchId: string, tableId: string) {
  const ctx = await requireRestaurantAdmin();
  return runAction(async () => {
    await tables.regenerateTableQrToken(ctx, tableId);
    revalidateTables(branchId);
  });
}

export async function updateTableAction(
  branchId: string,
  tableId: string,
  input: Parameters<typeof tables.updateTable>[2],
) {
  const ctx = await requireRestaurantAdmin();
  return runAction(async () => {
    await tables.updateTable(ctx, tableId, input);
    revalidateTables(branchId);
  });
}

export async function deleteTableAction(branchId: string, tableId: string) {
  const ctx = await requireRestaurantAdmin();
  return runAction(async () => {
    const res = await tables.deleteTable(ctx, tableId);
    revalidateTables(branchId);
    return res;
  });
}

export async function reorderTablesAction(branchId: string, orderedIds: string[]) {
  const ctx = await requireRestaurantAdmin();
  return runAction(async () => {
    await tables.reorderTables(ctx, { parentId: branchId, orderedIds });
    revalidateTables(branchId);
  });
}
