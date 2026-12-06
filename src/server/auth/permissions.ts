/**
 * Yetki modeli: saf fonksiyonlar (DB'ye dokunmaz, birim testli).
 *
 * - Süper yönetici: platform. Restoran verisine (sipariş, ödeme, menü) bu bağlamla girmez.
 * - Restoran yöneticisi: kendi restoranının tüm şubeleri, şubelerde tüm roller.
 * - Garson / kasa / mutfak: yalnızca atandığı şube(ler).
 */

export type AppRole = "RESTAURANT_ADMIN" | "WAITER" | "CASHIER" | "KITCHEN";
export type BranchRole = Exclude<AppRole, "RESTAURANT_ADMIN">;

export const BRANCH_ROLES = ["WAITER", "CASHIER", "KITCHEN"] as const satisfies readonly BranchRole[];

/** Şube ekranlarının adresi (/sube/<id>/<yol>) */
export const BRANCH_ROLE_PATH = { WAITER: "garson", CASHIER: "kasa", KITCHEN: "mutfak" } as const satisfies Record<BranchRole, string>;
export const BRANCH_ROLE_LABEL = { WAITER: "Garson", CASHIER: "Kasa", KITCHEN: "Mutfak" } as const satisfies Record<BranchRole, string>;

export interface MembershipInfo {
  branchId: string | null;
  role: AppRole;
  canVoidAndDiscount: boolean;
}

export interface AuthContext {
  userId: string;
  name: string;
  email: string;
  isSuperAdmin: boolean;
  restaurantId: string | null;
  restaurantName: string | null;
  memberships: MembershipInfo[];
  /** Restoran aboneliğinin (deneme veya aylık) bittiği an; süper yöneticide ve testlerde yok. */
  accessUntil?: Date | null;
}

/** Restorana bağlı kullanıcı bağlamı (restaurantId kesin). */
export interface TenantContext extends AuthContext {
  restaurantId: string;
  restaurantName: string;
}

export class UnauthorizedError extends Error {
  constructor(message = "Giriş yapmanız gerekiyor") {
    super(message);
    this.name = "UnauthorizedError";
  }
}

export class ForbiddenError extends Error {
  constructor(message = "Bu işlem için yetkiniz yok") {
    super(message);
    this.name = "ForbiddenError";
  }
}

export function isTenantContext(ctx: AuthContext): ctx is TenantContext {
  return !ctx.isSuperAdmin && ctx.restaurantId !== null;
}

/** Abonelik süresi dolmuş restoran kullanıcısı: panellere giremez, /abonelik sayfasına yönlenir. */
export function isSubscriptionExpired(ctx: AuthContext, now = new Date()): boolean {
  return !ctx.isSuperAdmin && ctx.accessUntil != null && ctx.accessUntil <= now;
}

export function isRestaurantAdmin(ctx: AuthContext): boolean {
  return isTenantContext(ctx) && ctx.memberships.some((m) => m.role === "RESTAURANT_ADMIN");
}

/**
 * Kullanıcının bir şubedeki rolleri. Restoran yöneticisi her şubede tüm rollere sahiptir.
 * DİKKAT: şubenin bu restorana ait olduğu ayrıca doğrulanmalıdır (requireBranchRole bunu yapar).
 */
export function branchRolesFor(ctx: AuthContext, branchId: string): BranchRole[] {
  if (!isTenantContext(ctx)) return [];
  if (isRestaurantAdmin(ctx)) return [...BRANCH_ROLES];
  const roles = new Set<BranchRole>();
  for (const m of ctx.memberships) {
    if (m.branchId === branchId && m.role !== "RESTAURANT_ADMIN") roles.add(m.role);
  }
  return [...roles];
}

export function hasBranchRole(ctx: AuthContext, branchId: string, anyOf: BranchRole[]): boolean {
  const roles = branchRolesFor(ctx, branchId);
  return anyOf.some((r) => roles.includes(r));
}

/** İptal / indirim / iade: yönetici her zaman; kasiyer yalnızca yetki işaretliyse. */
export function canVoidAndDiscount(ctx: AuthContext, branchId: string): boolean {
  if (!isTenantContext(ctx)) return false;
  if (isRestaurantAdmin(ctx)) return true;
  return ctx.memberships.some(
    (m) => m.branchId === branchId && m.role === "CASHIER" && m.canVoidAndDiscount,
  );
}

/** Garson/kasa/mutfak olarak atandığı şubeler (yönetici hariç). */
export function staffBranchIds(ctx: AuthContext): string[] {
  const ids = new Set<string>();
  for (const m of ctx.memberships) {
    if (m.branchId && m.role !== "RESTAURANT_ADMIN") ids.add(m.branchId);
  }
  return [...ids];
}

export function assertTenant(ctx: AuthContext): asserts ctx is TenantContext {
  if (!isTenantContext(ctx)) throw new ForbiddenError();
}

export function assertRestaurantAdmin(ctx: AuthContext): asserts ctx is TenantContext {
  if (!isRestaurantAdmin(ctx)) throw new ForbiddenError();
}

export function assertSuperAdmin(ctx: AuthContext): void {
  if (!ctx.isSuperAdmin) throw new ForbiddenError();
}

/** Girişten sonra kullanıcının gideceği yer. */
export function homePathFor(ctx: AuthContext): string {
  if (ctx.isSuperAdmin) return "/platform";
  if (isRestaurantAdmin(ctx)) return "/panel";
  const branches = staffBranchIds(ctx);
  if (branches.length === 1) {
    const roles = branchRolesFor(ctx, branches[0]);
    if (roles.length === 1) {
      return `/sube/${branches[0]}/${BRANCH_ROLE_PATH[roles[0]]}`;
    }
  }
  return "/sec";
}
