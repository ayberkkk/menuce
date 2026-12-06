import "server-only";
import type { z } from "zod";
import type { TenantContext } from "@/server/auth/permissions";
import { withTenant, type TenantDb } from "@/server/db/tenant";
import { ConflictError, NotFoundError, ValidationError, mapUnique } from "@/server/errors";
import { hashPassword } from "@/lib/password";
import { passwordSchema, staffCreateSchema, staffUpdateSchema } from "@/lib/schemas";
import { writeAudit } from "./audit";
import { assertAdmin } from "./guards";

const EMAIL_TAKEN = "Bu e-posta adresi başka bir hesapta kullanılıyor";

type StaffInput = z.output<typeof staffUpdateSchema>;

export async function listStaff(ctx: TenantContext) {
  assertAdmin(ctx);
  const users = await withTenant(ctx, (db) =>
    db.user.findMany({
      where: { restaurantId: ctx.restaurantId },
      orderBy: [{ isActive: "desc" }, { name: "asc" }],
      select: {
        id: true,
        name: true,
        email: true,
        isActive: true,
        memberships: {
          select: { role: true, canVoidAndDiscount: true, branch: { select: { id: true, name: true } } },
        },
      },
    }),
  );
  return users.map((u) => ({
    ...u,
    isAdmin: u.memberships.some((m) => m.role === "RESTAURANT_ADMIN"),
  }));
}

export async function getStaff(ctx: TenantContext, userId: string) {
  assertAdmin(ctx);
  const user = await withTenant(ctx, (db) =>
    db.user.findFirst({
      where: { id: userId, restaurantId: ctx.restaurantId },
      select: {
        id: true,
        name: true,
        email: true,
        isActive: true,
        memberships: { select: { role: true, branchId: true, canVoidAndDiscount: true } },
      },
    }),
  );
  if (!user) throw new NotFoundError("Personel");
  const byBranch = new Map<
    string,
    { branchId: string; waiter: boolean; cashier: boolean; kitchen: boolean; canVoidAndDiscount: boolean }
  >();
  for (const m of user.memberships) {
    if (!m.branchId) continue;
    const a = byBranch.get(m.branchId) ?? { branchId: m.branchId, waiter: false, cashier: false, kitchen: false, canVoidAndDiscount: false };
    if (m.role === "WAITER") a.waiter = true;
    if (m.role === "KITCHEN") a.kitchen = true;
    if (m.role === "CASHIER") {
      a.cashier = true;
      a.canVoidAndDiscount = m.canVoidAndDiscount;
    }
    byBranch.set(m.branchId, a);
  }
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    isActive: user.isActive,
    isAdmin: user.memberships.some((m) => m.role === "RESTAURANT_ADMIN"),
    assignments: [...byBranch.values()],
  };
}

export async function createStaff(ctx: TenantContext, input: z.input<typeof staffCreateSchema>) {
  assertAdmin(ctx);
  const { password, ...data } = staffCreateSchema.parse(input);
  const passwordHash = await hashPassword(password);
  return withTenant(ctx, async (db) => {
    await assertBranchesExist(db, data.assignments.map((a) => a.branchId));
    const user = await mapUnique(
      () =>
        db.user.create({
          data: { restaurantId: ctx.restaurantId, name: data.name, email: data.email, passwordHash },
          select: { id: true },
        }),
      EMAIL_TAKEN,
    );
    await db.membership.createMany({ data: membershipRows(ctx.restaurantId, user.id, data) });
    await writeAudit(db, ctx, {
      action: "STAFF_CREATE",
      entityType: "User",
      entityId: user.id,
      after: describeRoles(data),
    });
    return user;
  });
}

export async function updateStaff(ctx: TenantContext, userId: string, input: z.input<typeof staffUpdateSchema>) {
  assertAdmin(ctx);
  const data = staffUpdateSchema.parse(input);
  await withTenant(ctx, async (db) => {
    const user = await db.user.findFirst({
      where: { id: userId, restaurantId: ctx.restaurantId },
      select: { id: true, memberships: { select: { role: true } } },
    });
    if (!user) throw new NotFoundError("Personel");
    const wasAdmin = user.memberships.some((m) => m.role === "RESTAURANT_ADMIN");
    if (userId === ctx.userId && wasAdmin && !data.isAdmin) {
      throw new ValidationError("Kendi yönetici yetkinizi kaldıramazsınız");
    }
    await assertBranchesExist(db, data.assignments.map((a) => a.branchId));

    await mapUnique(
      () => db.user.update({ where: { id: userId }, data: { name: data.name, email: data.email } }),
      EMAIL_TAKEN,
    );
    await db.membership.deleteMany({ where: { userId } });
    await db.membership.createMany({ data: membershipRows(ctx.restaurantId, userId, data) });
    await writeAudit(db, ctx, {
      action: "STAFF_UPDATE",
      entityType: "User",
      entityId: userId,
      after: describeRoles(data),
    });
  });
}

/** Pasife alınan personelin açık oturumu hemen düşer (sessionVersion artar). */
export async function setStaffActive(ctx: TenantContext, userId: string, isActive: boolean) {
  assertAdmin(ctx);
  if (userId === ctx.userId && !isActive) throw new ValidationError("Kendi hesabınızı pasife alamazsınız");
  await withTenant(ctx, async (db) => {
    const res = await db.user.updateMany({
      where: { id: userId, restaurantId: ctx.restaurantId },
      data: { isActive, sessionVersion: { increment: 1 } },
    });
    if (res.count === 0) throw new NotFoundError("Personel");
    if (!isActive) await assertAnotherActiveAdmin(db);
    await writeAudit(db, ctx, {
      action: isActive ? "STAFF_UPDATE" : "STAFF_DEACTIVATE",
      entityType: "User",
      entityId: userId,
      after: { isActive },
    });
  });
}

export async function resetStaffPassword(ctx: TenantContext, userId: string, password: string) {
  assertAdmin(ctx);
  const passwordHash = await hashPassword(passwordSchema.parse(password));
  await withTenant(ctx, async (db) => {
    const res = await db.user.updateMany({
      where: { id: userId, restaurantId: ctx.restaurantId },
      data: { passwordHash, sessionVersion: { increment: 1 } },
    });
    if (res.count === 0) throw new NotFoundError("Personel");
    await writeAudit(db, ctx, { action: "STAFF_UPDATE", entityType: "User", entityId: userId, after: { passwordReset: true } });
  });
}

// ───────────── yardımcılar ─────────────

function membershipRows(restaurantId: string, userId: string, data: StaffInput) {
  const rows: {
    restaurantId: string;
    userId: string;
    branchId: string | null;
    role: "RESTAURANT_ADMIN" | "WAITER" | "CASHIER" | "KITCHEN";
    canVoidAndDiscount: boolean;
  }[] = [];
  if (data.isAdmin) rows.push({ restaurantId, userId, branchId: null, role: "RESTAURANT_ADMIN", canVoidAndDiscount: false });
  const seen = new Set<string>();
  for (const a of data.assignments) {
    if (seen.has(a.branchId)) throw new ValidationError("Aynı şube iki kez seçilmiş");
    seen.add(a.branchId);
    if (a.waiter) rows.push({ restaurantId, userId, branchId: a.branchId, role: "WAITER", canVoidAndDiscount: false });
    if (a.cashier) {
      rows.push({ restaurantId, userId, branchId: a.branchId, role: "CASHIER", canVoidAndDiscount: a.canVoidAndDiscount });
    }
    if (a.kitchen) rows.push({ restaurantId, userId, branchId: a.branchId, role: "KITCHEN", canVoidAndDiscount: false });
  }
  return rows;
}

function describeRoles(data: StaffInput) {
  return {
    name: data.name,
    email: data.email,
    isAdmin: data.isAdmin,
    assignments: data.assignments.filter((a) => a.waiter || a.cashier || a.kitchen),
  };
}

async function assertBranchesExist(db: TenantDb, branchIds: string[]) {
  const unique = [...new Set(branchIds)];
  if (unique.length === 0) return;
  const count = await db.branch.count({ where: { id: { in: unique } } });
  if (count !== unique.length) throw new NotFoundError("Şube");
}

async function assertAnotherActiveAdmin(db: TenantDb) {
  const admins = await db.membership.count({ where: { role: "RESTAURANT_ADMIN", user: { isActive: true } } });
  if (admins === 0) throw new ConflictError("Restoranda en az bir aktif yönetici kalmalı");
}
