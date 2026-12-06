"use server";

import { headers } from "next/headers";
import { isRateLimited, recordHit } from "@/lib/rate-limit";
import { contactSchema } from "@/lib/schemas";
import { notifyOwner } from "@/server/email/send";
import { contactEmail } from "@/server/email/templates";

export type ContactField = "name" | "email" | "phone" | "restaurant" | "message";

export interface ContactState {
  ok?: boolean;
  error?: string;
  fieldErrors?: Partial<Record<ContactField, string>>;
  values?: Partial<Record<ContactField, string>>;
}

// Aynı IP'den saatte en fazla 5 mesaj
const MAX_MESSAGES = 5;
const WINDOW_MS = 60 * 60 * 1000;

/** Tanıtım sayfasındaki iletişim formu: mesaj platform sahibine e-postayla gider (Yanıtla → gönderene). */
export async function contactAction(_prev: ContactState, formData: FormData): Promise<ContactState> {
  const raw = Object.fromEntries(
    (["name", "email", "phone", "restaurant", "message"] as const).map((k) => [k, String(formData.get(k) ?? "")]),
  ) as Record<ContactField, string>;

  // Bot tuzağı: insanlara görünmeyen alan doluysa başarılı gibi yapıp hiçbir şey gönderme
  if (String(formData.get("website") ?? "") !== "") return { ok: true };

  const parsed = contactSchema.safeParse(raw);
  if (!parsed.success) {
    const fieldErrors: ContactState["fieldErrors"] = {};
    for (const issue of parsed.error.issues) fieldErrors[issue.path[0] as ContactField] ??= issue.message;
    return { fieldErrors, values: raw };
  }

  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ?? "yerel";
  const key = `contact:${ip}`;
  if (isRateLimited(key, MAX_MESSAGES, WINDOW_MS)) {
    return { error: "Çok fazla mesaj gönderildi. Lütfen bir saat sonra tekrar deneyin.", values: raw };
  }

  const sent = await notifyOwner(contactEmail({ ...parsed.data, at: new Date() }));
  if (!sent.ok) {
    return { error: "Mesajınız şu an gönderilemedi. Lütfen biraz sonra tekrar deneyin.", values: raw };
  }
  recordHit(key);
  return { ok: true };
}
