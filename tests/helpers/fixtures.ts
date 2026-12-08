import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { hashPassword } from "@/lib/password";

/**
 * Sahip (süper kullanıcı) rolüyle bağlanan istemci: RLS'e takılmaz.
 * Yalnızca test verisi kurmak ve "DB'de gerçekten ne var" diye bakmak için.
 */
export const ownerDb = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }),
});

export const TEST_PASSWORD = "Test.Sifre.123";

const TABLES = [
  "AuditLog",
  "MenuVisitStat",
  "AiUsageStat",
  "CustomerOrder",
  "Payment",
  "Discount",
  "OrderItem",
  "Order",
  "Check",
  "Table",
  "BranchItemOverride",
  "MenuItem",
  "Category",
  "Membership",
  "User",
  "Branch",
  "Menu",
  "Restaurant",
];

export async function truncateAll() {
  await ownerDb.$executeRawUnsafe(
    `TRUNCATE ${TABLES.map((t) => `"${t}"`).join(", ")} RESTART IDENTITY CASCADE`,
  );
}

let passwordHash: string | undefined;

/** Bir restoranı tüm alt kayıtlarıyla (her modelden en az bir satır) kurar. */
export async function createRestaurantFixture(prefix: string) {
  passwordHash ??= await hashPassword(TEST_PASSWORD);
  const db = ownerDb;

  const restaurant = await db.restaurant.create({
    data: { slug: `${prefix}-restoran`, name: `${prefix.toUpperCase()} Restoran` },
  });
  const rid = restaurant.id;

  const menu = await db.menu.create({ data: { restaurantId: rid, name: `${prefix} menü` } });
  const category = await db.category.create({
    data: { restaurantId: rid, menuId: menu.id, name: "Kebaplar", sortOrder: 0 },
  });
  const item = await db.menuItem.create({
    data: {
      restaurantId: rid,
      categoryId: category.id,
      name: `${prefix} Adana`,
      priceKurus: 42000,
      sortOrder: 0,
    },
  });
  const branch = await db.branch.create({
    data: { restaurantId: rid, slug: "merkez", name: "Merkez", menuId: menu.id },
  });
  const branch2 = await db.branch.create({
    data: { restaurantId: rid, slug: "sahil", name: "Sahil", menuId: menu.id },
  });
  const table = await db.table.create({
    data: { restaurantId: rid, branchId: branch.id, name: "1", sortOrder: 0 },
  });

  const mkUser = (role: string) =>
    db.user.create({
      data: {
        email: `${role}@${prefix}.test`,
        name: `${prefix} ${role}`,
        passwordHash: passwordHash!,
        restaurantId: rid,
      },
    });
  const admin = await mkUser("yonetici");
  const waiter = await mkUser("garson");
  const cashier = await mkUser("kasa");
  const kitchen = await mkUser("mutfak");
  await db.membership.createMany({
    data: [
      { restaurantId: rid, userId: admin.id, role: "RESTAURANT_ADMIN" },
      { restaurantId: rid, userId: waiter.id, branchId: branch.id, role: "WAITER" },
      { restaurantId: rid, userId: cashier.id, branchId: branch.id, role: "CASHIER" },
      { restaurantId: rid, userId: kitchen.id, branchId: branch.id, role: "KITCHEN" },
    ],
  });

  const override = await db.branchItemOverride.create({
    data: {
      restaurantId: rid,
      branchId: branch.id,
      menuItemId: item.id,
      availability: "SOLD_OUT",
      updatedById: admin.id,
    },
  });
  const check = await db.check.create({
    data: {
      restaurantId: rid,
      branchId: branch.id,
      tableId: table.id,
      openedById: waiter.id,
      subtotalKurus: 84000,
      totalKurus: 84000,
    },
  });
  const order = await db.order.create({
    data: { restaurantId: rid, branchId: branch.id, checkId: check.id, createdById: waiter.id },
  });
  const orderItem = await db.orderItem.create({
    data: {
      restaurantId: rid,
      orderId: order.id,
      menuItemId: item.id,
      nameSnapshot: item.name,
      unitPriceKurus: item.priceKurus,
      quantity: 2,
    },
  });
  const discount = await db.discount.create({
    data: {
      restaurantId: rid,
      checkId: check.id,
      type: "AMOUNT",
      value: 1000,
      amountKurus: 1000,
      reason: "test",
      createdById: admin.id,
    },
  });
  const payment = await db.payment.create({
    data: {
      restaurantId: rid,
      branchId: branch.id,
      checkId: check.id,
      amountKurus: 5000,
      method: "CASH",
      cashierId: cashier.id,
    },
  });
  // Reddedilmiş eski bir QR isteği (bekleyen listesine ve sayaçlara karışmaz)
  const customerOrder = await db.customerOrder.create({
    data: {
      restaurantId: rid,
      branchId: branch.id,
      tableId: table.id,
      status: "REJECTED",
      items: [{ menuItemId: item.id, name: item.name, priceKurus: item.priceKurus, quantity: 1, note: null }],
      totalKurus: item.priceKurus,
      clientRequestId: `fixture-${prefix}`,
      createdAt: new Date(Date.now() - 24 * 60 * 60 * 1000),
    },
  });
  const visitStat = await db.menuVisitStat.create({
    data: { restaurantId: rid, branchId: branch.id, day: new Date("2026-01-01T00:00:00Z"), hour: 12, source: "QR", count: 3 },
  });
  const aiStat = await db.aiUsageStat.create({
    data: { restaurantId: rid, day: new Date("2026-01-01T00:00:00Z"), feature: "DESCRIBE", requests: 2 },
  });
  const audit = await db.auditLog.create({
    data: {
      restaurantId: rid,
      actorId: admin.id,
      action: "DISCOUNT_APPLY",
      entityType: "Discount",
      entityId: discount.id,
    },
  });

  return {
    restaurant,
    menu,
    category,
    item,
    branch,
    branch2,
    table,
    admin,
    waiter,
    cashier,
    kitchen,
    override,
    check,
    order,
    orderItem,
    discount,
    payment,
    customerOrder,
    visitStat,
    aiStat,
    audit,
  };
}

export type RestaurantFixture = Awaited<ReturnType<typeof createRestaurantFixture>>;

export async function createSuperAdmin() {
  passwordHash ??= await hashPassword(TEST_PASSWORD);
  return ownerDb.user.create({
    data: {
      email: "super@platform.test",
      name: "Süper",
      passwordHash,
      isSuperAdmin: true,
    },
  });
}

export async function setupTwoRestaurants() {
  await truncateAll();
  const a = await createRestaurantFixture("a");
  const b = await createRestaurantFixture("b");
  const superAdmin = await createSuperAdmin();
  return { a, b, superAdmin };
}

/** withTenant'a verilecek kapsam */
export const scopeOf = (f: RestaurantFixture) => ({ restaurantId: f.restaurant.id });

/** Gerçek oturum yükleme yolundan geçen yetki bağlamı. */
export async function ctxFor(user: { id: string }) {
  const { loadAuthContext } = await import("@/server/auth/context");
  const { sessionVersion } = await ownerDb.user.findUniqueOrThrow({
    where: { id: user.id },
    select: { sessionVersion: true },
  });
  const ctx = await loadAuthContext(user.id, sessionVersion);
  if (!ctx) throw new Error(`bağlam yüklenemedi: ${user.id}`);
  return ctx as import("@/server/auth/permissions").TenantContext;
}
