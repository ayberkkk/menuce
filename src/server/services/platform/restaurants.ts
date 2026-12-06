import "server-only";
import { startOfIstanbulDay, startOfIstanbulMonth } from "@/lib/time";
import type { z } from "zod";
import type { AuthContext } from "@/server/auth/permissions";
import { withSystem } from "@/server/db/system";
import { NotFoundError, mapUnique } from "@/server/errors";
import { hashPassword } from "@/lib/password";
import { extendOneMonth, trialEndFrom } from "@/lib/subscription";
import {
  adminCreateSchema,
  passwordSchema,
  restaurantCreateSchema,
} from "@/lib/schemas";
import { writeAudit } from "../audit";
import { assertSuperAdmin } from "../guards";

/**
 * Süper yönetici (platform) işlemleri. RLS'i atlayan withSystem kullanır; her fonksiyon
 * önce assertSuperAdmin ile kontrol eder. Restoranların sipariş/ödeme detayına girmez,
 * yalnızca sayıları görür.
 */

export async function platformSummary(ctx: AuthContext) {
  assertSuperAdmin(ctx);
  const now = new Date();
  const startOfMonth = startOfIstanbulMonth(now);
  const startOfDay = startOfIstanbulDay(now);
  return withSystem(async (db) => {
    // Transaction tek bağlantı kullanır: sorgular sırayla çalışmalı (paralel değil)
    const activeRestaurants = await db.restaurant.count({
      where: { isActive: true },
    });
    const totalRestaurants = await db.restaurant.count();
    const branches = await db.branch.count({ where: { isActive: true } });
    const ordersTotal = await db.order.count();
    const ordersMonth = await db.order.count({
      where: { createdAt: { gte: startOfMonth } },
    });
    const ordersToday = await db.order.count({
      where: { createdAt: { gte: startOfDay } },
    });
    return {
      activeRestaurants,
      totalRestaurants,
      branches,
      ordersTotal,
      ordersMonth,
      ordersToday,
    };
  });
}

export async function listRestaurants(ctx: AuthContext) {
  assertSuperAdmin(ctx);
  return withSystem((db) =>
    db.restaurant.findMany({
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        name: true,
        slug: true,
        isActive: true,
        createdAt: true,
        trialEndsAt: true,
        paidUntil: true,
        _count: { select: { branches: true, users: true } },
      },
    }),
  );
}

export async function getRestaurant(ctx: AuthContext, restaurantId: string) {
  assertSuperAdmin(ctx);
  const r = await withSystem((db) =>
    db.restaurant.findUnique({
      where: { id: restaurantId },
      select: {
        id: true,
        name: true,
        slug: true,
        isActive: true,
        createdAt: true,
        trialEndsAt: true,
        paidUntil: true,
        branches: {
          select: { id: true, name: true, slug: true, isActive: true },
          orderBy: { name: "asc" },
        },
        users: {
          where: { memberships: { some: { role: "RESTAURANT_ADMIN" } } },
          select: { id: true, name: true, email: true, isActive: true },
          orderBy: { name: "asc" },
        },
        _count: { select: { users: true } },
      },
    }),
  );
  if (!r) throw new NotFoundError("Restoran");
  const orders = await withSystem((db) =>
    db.order.count({ where: { restaurantId } }),
  );
  return { ...r, orderCount: orders };
}

/** Yeni restoran + ilk yönetici hesabı + boş "Ana Menü". */
export async function createRestaurant(
  ctx: AuthContext,
  input: z.input<typeof restaurantCreateSchema>,
) {
  assertSuperAdmin(ctx);
  const data = restaurantCreateSchema.parse(input);
  const passwordHash = await hashPassword(data.adminPassword);
  return withSystem(async (db) => {
    const restaurant = await mapUnique(
      () =>
        db.restaurant.create({
          data: {
            name: data.name,
            slug: data.slug,
            trialEndsAt: trialEndFrom(new Date()),
          },
          select: { id: true },
        }),
      "Bu kısa ad başka bir restoranda kullanılıyor",
    );
    await db.menu.create({
      data: { restaurantId: restaurant.id, name: "Ana Menü" },
    });
    const admin = await mapUnique(
      () =>
        db.user.create({
          data: {
            restaurantId: restaurant.id,
            name: data.adminName,
            email: data.adminEmail,
            passwordHash,
          },
          select: { id: true },
        }),
      "Bu e-posta adresi başka bir hesapta kullanılıyor",
    );
    await db.membership.create({
      data: {
        restaurantId: restaurant.id,
        userId: admin.id,
        role: "RESTAURANT_ADMIN",
      },
    });
    await writeAudit(
      db,
      { userId: ctx.userId, restaurantId: restaurant.id },
      {
        action: "RESTAURANT_CREATE",
        entityType: "Restaurant",
        entityId: restaurant.id,
        after: {
          name: data.name,
          slug: data.slug,
          adminEmail: data.adminEmail,
        },
      },
    );
    return restaurant;
  });
}

export async function setRestaurantActive(
  ctx: AuthContext,
  restaurantId: string,
  isActive: boolean,
) {
  assertSuperAdmin(ctx);
  await withSystem(async (db) => {
    const res = await db.restaurant.updateMany({
      where: { id: restaurantId },
      data: { isActive },
    });
    if (res.count === 0) throw new NotFoundError("Restoran");
    await writeAudit(
      db,
      { userId: ctx.userId, restaurantId },
      {
        action: "RESTAURANT_STATUS_CHANGE",
        entityType: "Restaurant",
        entityId: restaurantId,
        after: { isActive },
      },
    );
  });
}

export async function addRestaurantAdmin(
  ctx: AuthContext,
  restaurantId: string,
  input: z.input<typeof adminCreateSchema>,
) {
  assertSuperAdmin(ctx);
  const data = adminCreateSchema.parse(input);
  const passwordHash = await hashPassword(data.password);
  return withSystem(async (db) => {
    const r = await db.restaurant.findUnique({
      where: { id: restaurantId },
      select: { id: true },
    });
    if (!r) throw new NotFoundError("Restoran");
    const user = await mapUnique(
      () =>
        db.user.create({
          data: {
            restaurantId,
            name: data.name,
            email: data.email,
            passwordHash,
          },
          select: { id: true },
        }),
      "Bu e-posta adresi başka bir hesapta kullanılıyor",
    );
    await db.membership.create({
      data: { restaurantId, userId: user.id, role: "RESTAURANT_ADMIN" },
    });
    await writeAudit(
      db,
      { userId: ctx.userId, restaurantId },
      {
        action: "STAFF_CREATE",
        entityType: "User",
        entityId: user.id,
        after: { email: data.email, isAdmin: true },
      },
    );
    return user;
  });
}

/** Restoran yöneticisinin şifresini sıfırlar (yalnızca o restoranın yöneticileri). */
export async function resetRestaurantAdminPassword(
  ctx: AuthContext,
  restaurantId: string,
  userId: string,
  password: string,
) {
  assertSuperAdmin(ctx);
  const passwordHash = await hashPassword(passwordSchema.parse(password));
  await withSystem(async (db) => {
    const res = await db.user.updateMany({
      where: {
        id: userId,
        restaurantId,
        memberships: { some: { role: "RESTAURANT_ADMIN" } },
      },
      data: { passwordHash, sessionVersion: { increment: 1 } },
    });
    if (res.count === 0) throw new NotFoundError("Yönetici");
    await writeAudit(
      db,
      { userId: ctx.userId, restaurantId },
      {
        action: "STAFF_UPDATE",
        entityType: "User",
        entityId: userId,
        after: { passwordReset: true },
      },
    );
  });
}

/**
 * Aylık abonelik ödemesi alındı (havale/EFT, elle onay): erişim 1 ay uzar.
 * Süre bitmediyse kalan sürenin üstüne eklenir. Denetim kaydına yazılır.
 */
export async function recordMonthlyPayment(
  ctx: AuthContext,
  restaurantId: string,
  now: Date = new Date(),
) {
  assertSuperAdmin(ctx);
  return withSystem(async (db) => {
    const r = await db.restaurant.findUnique({
      where: { id: restaurantId },
      select: { trialEndsAt: true, paidUntil: true },
    });
    if (!r) throw new NotFoundError("Restoran");
    const paidUntil = extendOneMonth(r, now);
    await db.restaurant.update({
      where: { id: restaurantId },
      data: { paidUntil },
    });
    await writeAudit(
      db,
      { userId: ctx.userId, restaurantId },
      {
        action: "SUBSCRIPTION_PAYMENT",
        entityType: "Restaurant",
        entityId: restaurantId,
        before: { paidUntil: r.paidUntil?.toISOString() ?? null },
        after: { paidUntil: paidUntil.toISOString() },
      },
    );
    return { paidUntil };
  });
}
