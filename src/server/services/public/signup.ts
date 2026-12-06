import "server-only";
import type { z } from "zod";
import { hashPassword } from "@/lib/password";
import { signupSchema } from "@/lib/schemas";
import { slugify } from "@/lib/slug";
import { trialEndFrom } from "@/lib/subscription";
import { withSystem } from "@/server/db/system";
import { ConflictError, mapUnique } from "@/server/errors";
import { writeAudit } from "../audit";

/**
 * Herkese açık kayıt: yeni restoran + ilk restoran yöneticisi + boş "Ana Menü".
 * Oturum gerektirmez; bu yüzden withSystem ile çalışır ve yalnızca yeni kayıtlar oluşturur,
 * hiçbir mevcut kiracı verisini okumaz (yalnızca kısa ad çakışması için slug listesine bakar).
 * Hepsi tek işlemde: e-posta çakışırsa restoran da oluşmaz.
 */
export async function signupRestaurant(input: z.input<typeof signupSchema>) {
  const data = signupSchema.parse(input);
  const passwordHash = await hashPassword(data.password);
  const trialEndsAt = trialEndFrom(new Date());
  return withSystem(async (db) => {
    const slug = await freeSlug(db, data.restaurantName);
    const restaurant = await mapUnique(
      () =>
        db.restaurant.create({
          data: {
            name: data.restaurantName,
            slug,
            trialEndsAt,
          },
          select: { id: true, slug: true },
        }),
      "Kayıt sırasında bir çakışma oldu, lütfen tekrar deneyin",
    );
    await db.menu.create({
      data: { restaurantId: restaurant.id, name: "Ana Menü" },
    });
    const admin = await mapUnique(
      () =>
        db.user.create({
          data: {
            restaurantId: restaurant.id,
            name: data.name,
            email: data.email,
            passwordHash,
          },
          select: { id: true },
        }),
      "Bu e-posta adresiyle zaten bir hesap var. Giriş yapmayı deneyin.",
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
      { userId: admin.id, restaurantId: restaurant.id },
      {
        action: "RESTAURANT_CREATE",
        entityType: "Restaurant",
        entityId: restaurant.id,
        after: {
          name: data.restaurantName,
          slug,
          adminEmail: data.email,
          source: "kayit",
        },
      },
    );
    return {
      restaurantId: restaurant.id,
      slug: restaurant.slug,
      userId: admin.id,
      email: data.email,
      name: data.name,
      restaurantName: data.restaurantName,
      trialEndsAt,
    };
  });
}

type SystemDb = Parameters<Parameters<typeof withSystem>[0]>[0];

/** "Örnek Kebap" → ornek-kebap; doluysa ornek-kebap-2, -3 … */
async function freeSlug(db: SystemDb, restaurantName: string): Promise<string> {
  let base = slugify(restaurantName).slice(0, 52).replace(/-+$/g, "");
  if (base.length < 2) base = "restoran";
  const taken = new Set(
    (
      await db.restaurant.findMany({
        where: { slug: { startsWith: base } },
        select: { slug: true },
      })
    ).map((r) => r.slug),
  );
  if (!taken.has(base)) return base;
  for (let n = 2; n < 1000; n++) {
    const candidate = `${base}-${n}`;
    if (!taken.has(candidate)) return candidate;
  }
  throw new ConflictError(
    "Bu restoran adıyla çok fazla kayıt var, adı biraz değiştirin",
  );
}
