"use server";

import sharp from "sharp";
import { revalidatePath } from "next/cache";
import { runAction } from "@/server/action";
import { requireRestaurantAdmin } from "@/server/auth/session";
import { revalidatePublicMenu } from "@/server/public/revalidate";
import { ValidationError } from "@/server/errors";
import { MAX_UPLOAD_BYTES } from "@/server/storage/images";
import * as ai from "@/server/services/menu-ai";
import * as content from "@/server/services/menu-content";

type Second<F extends (...a: never[]) => unknown> = Parameters<F>[1];
type Third<F extends (...a: never[]) => unknown> = Parameters<F>[2];

function revalidateMenu(restaurantId: string, menuId: string) {
  revalidatePath("/panel/menuler");
  revalidatePath(`/panel/menuler/${menuId}`);
  revalidatePath(`/panel/menuler/${menuId}/ceviri`);
  revalidatePublicMenu(restaurantId);
}

// ───────────── Yapay zekâ önerileri (kaydetmez) ─────────────

export async function suggestDescriptionAction(input: Second<typeof ai.suggestDescription>) {
  const ctx = await requireRestaurantAdmin();
  return runAction(() => ai.suggestDescription(ctx, input));
}

export async function suggestMissingDescriptionsAction(menuId: string) {
  const ctx = await requireRestaurantAdmin();
  return runAction(() => ai.suggestMissingDescriptions(ctx, menuId));
}

export async function suggestTranslationsAction(menuId: string, lang: Third<typeof ai.suggestTranslations>, onlyMissing: boolean) {
  const ctx = await requireRestaurantAdmin();
  return runAction(() => ai.suggestTranslations(ctx, menuId, lang, { onlyMissing }));
}

/** FormData: files (1–4 fotoğraf). Fotoğraflar yalnızca bellekte işlenir, kaydedilmez. */
export async function readMenuFromImagesAction(formData: FormData) {
  const ctx = await requireRestaurantAdmin();
  return runAction(async () => {
    const files = formData.getAll("files").filter((f): f is File => f instanceof File && f.size > 0);
    if (files.length === 0) throw new ValidationError("En az bir fotoğraf seçin");
    if (files.length > 4) throw new ValidationError("Tek seferde en fazla 4 fotoğraf");
    const images: { mime: string; base64: string }[] = [];
    for (const f of files) {
      if (f.size > MAX_UPLOAD_BYTES * 2) throw new ValidationError("Her fotoğraf en fazla 10 MB olabilir");
      // Telefon fotoğrafı (HEIC dahil) → döndürülmüş, en fazla 2000 px JPEG: model okusun, istek küçük kalsın
      const buffer = await sharp(Buffer.from(await f.arrayBuffer()), { failOn: "error" })
        .rotate()
        .resize({ width: 2000, height: 2000, fit: "inside", withoutEnlargement: true })
        .jpeg({ quality: 85 })
        .toBuffer()
        .catch(() => {
          throw new ValidationError(`${f.name} okunamadı. JPG, PNG, WebP ya da HEIC fotoğraf seçin.`);
        });
      images.push({ mime: "image/jpeg", base64: buffer.toString("base64") });
    }
    return ai.readMenuFromImages(ctx, images);
  });
}

// ───────────── Kayıt (yönetici onayından sonra) ─────────────

export async function saveDescriptionsAction(menuId: string, input: Third<typeof content.saveDescriptions>) {
  const ctx = await requireRestaurantAdmin();
  return runAction(async () => {
    const res = await content.saveDescriptions(ctx, menuId, input);
    revalidateMenu(ctx.restaurantId, menuId);
    return res;
  });
}

export async function saveTranslationsAction(menuId: string, input: Third<typeof content.saveTranslations>) {
  const ctx = await requireRestaurantAdmin();
  return runAction(async () => {
    const res = await content.saveTranslations(ctx, menuId, input);
    revalidateMenu(ctx.restaurantId, menuId);
    return res;
  });
}

export async function setMenuLanguagesAction(menuId: string, languages: Second<typeof content.setMenuLanguages>) {
  const ctx = await requireRestaurantAdmin();
  return runAction(async () => {
    const res = await content.setMenuLanguages(ctx, languages);
    revalidateMenu(ctx.restaurantId, menuId);
    revalidatePath("/panel/gorunum");
    return res;
  });
}

export async function importMenuAction(menuId: string, input: Third<typeof content.importMenu>) {
  const ctx = await requireRestaurantAdmin();
  return runAction(async () => {
    const res = await content.importMenu(ctx, menuId, input);
    revalidateMenu(ctx.restaurantId, menuId);
    return res;
  });
}
