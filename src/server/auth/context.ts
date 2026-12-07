import "server-only";
import { withSystem } from "@/server/db/system";
import { hashPassword, normalizeEmail, verifyPassword } from "@/lib/password";
import { accessUntil, billingEnabled } from "@/lib/subscription";
import type { AuthContext } from "./permissions";

// Kullanıcı yoksa da aynı sürede cevap vermek için gerçek bir hash'e karşı doğrulama yapılır
// (e-posta varlığını zamanlamadan tahmin etmeyi zorlaştırır).
let dummyHash: Promise<string> | undefined;
function getDummyHash() {
  dummyHash ??= hashPassword("menuce-dummy-password");
  return dummyHash;
}

export interface VerifiedUser {
  id: string;
  name: string;
  email: string;
  sessionVersion: number;
}

/** E-posta + şifre doğrulama. Pasif kullanıcı veya pasif restoran giriş yapamaz. */
export async function verifyCredentials(
  email: string,
  password: string,
): Promise<VerifiedUser | null> {
  const user = await withSystem((db) =>
    db.user.findUnique({
      where: { email: normalizeEmail(email) },
      include: { restaurant: { select: { isActive: true } } },
    }),
  );

  const ok = await verifyPassword(user?.passwordHash ?? (await getDummyHash()), password);
  if (!user || !ok) return null;
  if (!user.isActive) return null;
  if (!user.isSuperAdmin && !user.restaurant?.isActive) return null;

  return {
    id: user.id,
    name: user.name,
    email: user.email,
    sessionVersion: user.sessionVersion,
  };
}

/**
 * Oturumdaki kullanıcı kimliğinden güncel yetki bağlamını kurar. Her istekte DB'den okunur:
 * pasife alınan kullanıcı/restoran/şube veya artırılmış sessionVersion anında etkili olur.
 */
export async function loadAuthContext(
  userId: string,
  sessionVersion: number,
): Promise<AuthContext | null> {
  const user = await withSystem((db) =>
    db.user.findUnique({
      where: { id: userId },
      include: {
        restaurant: { select: { name: true, isActive: true, trialEndsAt: true, paidUntil: true } },
        memberships: {
          select: {
            branchId: true,
            role: true,
            canVoidAndDiscount: true,
            branch: { select: { isActive: true } },
          },
        },
      },
    }),
  );

  if (!user || !user.isActive || user.sessionVersion !== sessionVersion) return null;
  if (!user.isSuperAdmin && !user.restaurant?.isActive) return null;

  return {
    userId: user.id,
    name: user.name,
    email: user.email,
    isSuperAdmin: user.isSuperAdmin,
    restaurantId: user.isSuperAdmin ? null : user.restaurantId,
    restaurantName: user.restaurant?.name ?? null,
    accessUntil:
      billingEnabled() && user.restaurant && !user.isSuperAdmin ? accessUntil(user.restaurant) : null,
    memberships: user.memberships
      // pasif şubedeki görevler yok sayılır
      .filter((m) => m.branchId === null || m.branch?.isActive)
      .map((m) => ({
        branchId: m.branchId,
        role: m.role,
        canVoidAndDiscount: m.canVoidAndDiscount,
      })),
  };
}
