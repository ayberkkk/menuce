import "server-only";
import type { ITXClientDenyList } from "@prisma/client/runtime/client";
import { Prisma } from "@/generated/prisma/client";
import { getPrisma } from "./client";

/**
 * Kiracı (restoran) kapsamlı veri erişimi.
 *
 * İzolasyon iki katmanlıdır:
 *  1. Bu dosyadaki Prisma uzantısı her sorguya `restaurantId` filtresini, her create'e
 *     `restaurantId` değerini kendisi ekler. Unutulan bir `where` başka restoranı döndüremez.
 *  2. Aynı transaction içinde `app.restaurant_id` ayarlanır; PostgreSQL RLS politikaları
 *     ham SQL dahil her sorguyu o restoranla sınırlar (prisma/migrations/*_rls).
 */

/** `restaurantId` sütunu olan ve uzantının otomatik kapsamladığı modeller. */
export const TENANT_MODELS = new Set<string>([
  "Membership",
  "Branch",
  "Menu",
  "Category",
  "MenuItem",
  "BranchItemOverride",
  "Table",
  "Check",
  "Order",
  "OrderItem",
  "Discount",
  "Payment",
  "CustomerOrder",
  "MenuVisitStat",
  "AiUsageStat",
]);
// Restaurant, User ve AuditLog bu listede değil: yalnızca RLS ile korunurlar.
// (User/AuditLog'da restaurantId null olabilir; Restaurant'ın anahtarı id'dir.)

export class TenantScopeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TenantScopeError";
  }
}

type AnyArgs = Record<string, unknown> & {
  where?: Record<string, unknown>;
  data?: unknown;
  create?: Record<string, unknown>;
};

function stampData(data: unknown, restaurantId: string, model: string): unknown {
  if (Array.isArray(data)) {
    return data.map((row) => stampData(row, restaurantId, model));
  }
  if (data && typeof data === "object") {
    const row = data as Record<string, unknown>;
    if (row.restaurantId !== undefined && row.restaurantId !== restaurantId) {
      throw new TenantScopeError(
        `${model}: başka bir restorana ait kayıt oluşturulamaz`,
      );
    }
    return { ...row, restaurantId };
  }
  return data;
}

function scopeWhere(where: Record<string, unknown> | undefined, restaurantId: string) {
  // Var olan bir restaurantId koşulu ezilir: her durumda yalnızca kendi restoranı.
  return { ...(where ?? {}), restaurantId };
}

export function tenantScopeExtension(restaurantId: string) {
  return Prisma.defineExtension({
    name: "menuce-tenant-scope",
    query: {
      $allModels: {
        async $allOperations({ model, operation, args, query }) {
          if (!TENANT_MODELS.has(model)) {
            return query(args);
          }
          const a = { ...(args as AnyArgs) };
          switch (operation) {
            case "create":
              a.data = stampData(a.data, restaurantId, model);
              break;
            case "createMany":
            case "createManyAndReturn":
              a.data = stampData(a.data, restaurantId, model);
              break;
            case "upsert":
              a.where = scopeWhere(a.where, restaurantId);
              a.create = stampData(a.create, restaurantId, model) as Record<string, unknown>;
              if (a.update && typeof a.update === "object" && "restaurantId" in a.update) {
                throw new TenantScopeError(`${model}: restaurantId değiştirilemez`);
              }
              break;
            case "update":
            case "updateMany":
            case "updateManyAndReturn":
              a.where = scopeWhere(a.where, restaurantId);
              if (a.data && typeof a.data === "object" && "restaurantId" in a.data) {
                throw new TenantScopeError(`${model}: restaurantId değiştirilemez`);
              }
              break;
            case "findUnique":
            case "findUniqueOrThrow":
            case "findFirst":
            case "findFirstOrThrow":
            case "findMany":
            case "delete":
            case "deleteMany":
            case "count":
            case "aggregate":
            case "groupBy":
              a.where = scopeWhere(a.where, restaurantId);
              break;
            default:
              throw new TenantScopeError(
                `${model}.${operation} kiracı kapsamında desteklenmiyor`,
              );
          }
          return query(a as typeof args);
        },
      },
    },
  });
}

function extendedClient(restaurantId: string) {
  return getPrisma().$extends(tenantScopeExtension(restaurantId));
}

/** withTenant içinde fn'e verilen istemci. */
export type TenantDb = Omit<ReturnType<typeof extendedClient>, ITXClientDenyList>;

/** withTenant'a verilebilecek en dar bağlam: yalnızca restoran kimliği. */
export interface TenantScope {
  restaurantId: string;
}

export interface TxOptions {
  maxWait?: number;
  timeout?: number;
  isolationLevel?: Prisma.TransactionIsolationLevel;
}

/**
 * fn'i tek bir transaction içinde, verilen restoranla sınırlı olarak çalıştırır.
 * `scope.restaurantId` her zaman oturumdan (AuthContext) veya sunucu tarafında çözülmüş
 * bir slug'dan gelmelidir; istemciden gelen bir değer asla buraya verilmez.
 */
export async function withTenant<T>(
  scope: TenantScope,
  fn: (db: TenantDb) => Promise<T>,
  options?: TxOptions,
): Promise<T> {
  const restaurantId = scope.restaurantId;
  if (!restaurantId) {
    throw new TenantScopeError("restaurantId olmadan kiracı işlemi yapılamaz");
  }
  const client = extendedClient(restaurantId);
  return client.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT set_config('app.restaurant_id', ${restaurantId}, true)`;
    return fn(tx);
  }, options);
}
