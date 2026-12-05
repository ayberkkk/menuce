import "server-only";
import { randomUUID } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { ValidationError } from "@/server/errors";

/**
 * Görsel depolama: yerel disk (Docker'da /data/uploads volume).
 * Yüklenen her görsel sharp ile doğrulanır, döndürülür, küçültülür ve webp'ye çevrilir;
 * orijinal dosya (EXIF/konum bilgisi dahil) saklanmaz.
 * Dosya adları rastgele UUID olduğu için URL'ler değişmez ve uzun süre önbelleklenebilir.
 * İleride S3 vb. için bu modülün arayüzü (saveImage / readImage / deleteImage) korunarak değiştirilebilir.
 */

/** items: ürün ve kategori görselleri (menü kopyalanınca yol paylaşılır), logo, cover: QR menü kapağı */
export type ImageKind = "items" | "logo" | "cover";

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const ALLOWED_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/avif", "image/heic", "image/heif"]);
const SIZES: Record<ImageKind, number> = { items: 1200, logo: 512, cover: 1800 };

// r/<restaurantId>/<kind>/<uuid>.webp
const PATH_PATTERN = /^r\/[a-z0-9]{10,40}\/(items|logo|cover)\/[0-9a-f-]{36}\.webp$/;

function uploadRoot(): string {
  return path.resolve(/*turbopackIgnore: true*/ process.env.UPLOAD_DIR ?? "./data/uploads");
}

export function isValidImagePath(p: string): boolean {
  return PATH_PATTERN.test(p);
}

function absolutePath(relPath: string): string {
  if (!isValidImagePath(relPath)) throw new ValidationError("Geçersiz görsel yolu");
  return path.join(/*turbopackIgnore: true*/ uploadRoot(), ...relPath.split("/"));
}

export function imageUrl(relPath: string | null | undefined): string | null {
  return relPath ? `/api/uploads/${relPath}` : null;
}

export async function saveImage(restaurantId: string, kind: ImageKind, file: File): Promise<string> {
  if (file.size === 0) throw new ValidationError("Dosya boş");
  if (file.size > MAX_UPLOAD_BYTES) throw new ValidationError("Görsel en fazla 5 MB olabilir");
  if (file.type && !ALLOWED_TYPES.has(file.type)) {
    throw new ValidationError("Yalnızca JPG, PNG, WebP, AVIF veya HEIC yüklenebilir");
  }

  const input = Buffer.from(await file.arrayBuffer());
  let output: Buffer;
  try {
    output = await sharp(input, { limitInputPixels: 40_000_000 })
      .rotate()
      .resize({ width: SIZES[kind], height: SIZES[kind], fit: "inside", withoutEnlargement: true })
      .webp({ quality: 80 })
      .toBuffer();
  } catch {
    throw new ValidationError("Dosya okunamadı; geçerli bir görsel seçin");
  }

  const relPath = `r/${restaurantId}/${kind}/${randomUUID()}.webp`;
  const abs = absolutePath(relPath);
  await mkdir(path.dirname(abs), { recursive: true });
  await writeFile(abs, output);
  return relPath;
}

export async function readImage(relPath: string): Promise<Buffer | null> {
  if (!isValidImagePath(relPath)) return null;
  try {
    return await readFile(absolutePath(relPath));
  } catch {
    return null;
  }
}

export async function deleteImage(relPath: string | null | undefined): Promise<void> {
  if (!relPath || !isValidImagePath(relPath)) return;
  await rm(absolutePath(relPath), { force: true });
}
