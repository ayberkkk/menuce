/**
 * Servis katmanı hataları. Mesajlar kullanıcıya gösterilebilir (Türkçe).
 * Action katmanı (src/server/action.ts) bunları { ok: false, error } sonucuna çevirir.
 */
export class AppError extends Error {
  constructor(
    message: string,
    readonly code: "NOT_FOUND" | "CONFLICT" | "VALIDATION" | "FORBIDDEN",
  ) {
    super(message);
    this.name = "AppError";
  }
}

export class NotFoundError extends AppError {
  constructor(what = "Kayıt") {
    super(`${what} bulunamadı`, "NOT_FOUND");
  }
}

export class ConflictError extends AppError {
  constructor(message: string) {
    super(message, "CONFLICT");
  }
}

export class ValidationError extends AppError {
  constructor(message: string) {
    super(message, "VALIDATION");
  }
}

export class PermissionError extends AppError {
  constructor(message = "Bu işlem için yetkiniz yok") {
    super(message, "FORBIDDEN");
  }
}

/** Prisma benzersizlik ihlali (P2002) mi? */
export function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code: unknown }).code === "P2002"
  );
}

/** Benzersizlik ihlalini anlamlı bir ConflictError'a çevirerek fn'i çalıştırır. */
export async function mapUnique<T>(fn: () => Promise<T>, message: string): Promise<T> {
  try {
    return await fn();
  } catch (error) {
    if (isUniqueViolation(error)) throw new ConflictError(message);
    throw error;
  }
}
