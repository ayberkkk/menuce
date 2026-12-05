import "server-only";
import { unstable_rethrow } from "next/navigation";
import { z } from "zod";
import { AppError, isUniqueViolation } from "./errors";
import { TenantScopeError } from "./db/tenant";

export type ActionResult<T = undefined> =
  | { ok: true; data: T }
  | { ok: false; error: string; fieldErrors?: Record<string, string> };

/**
 * Server action gövdesini sarar: bilinen hataları kullanıcı mesajına çevirir,
 * redirect/notFound gibi Next.js kontrol akışını olduğu gibi bırakır,
 * beklenmeyen hataları loglar ve genel bir mesaj döndürür.
 */
export async function runAction<T>(fn: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    return { ok: true, data: await fn() };
  } catch (error) {
    unstable_rethrow(error);
    if (error instanceof AppError) return { ok: false, error: error.message };
    if (error instanceof z.ZodError) {
      const fieldErrors: Record<string, string> = {};
      for (const issue of error.issues) {
        const key = issue.path.join(".");
        if (key && !fieldErrors[key]) fieldErrors[key] = issue.message;
      }
      return { ok: false, error: error.issues[0]?.message ?? "Geçersiz veri", fieldErrors };
    }
    if (isUniqueViolation(error)) return { ok: false, error: "Bu kayıt zaten var" };
    if (error instanceof TenantScopeError) {
      console.error("[tenant-scope]", error);
      return { ok: false, error: "Bu işlem için yetkiniz yok" };
    }
    console.error("[action]", error);
    return { ok: false, error: "Beklenmeyen bir hata oluştu. Lütfen tekrar deneyin." };
  }
}
