"use server";

import { headers } from "next/headers";
import { after } from "next/server";
import { signIn } from "@/auth";
import { signupSchema } from "@/lib/schemas";
import { isRateLimited, recordHit } from "@/lib/rate-limit";
import { AppError } from "@/server/errors";
import { signupRestaurant } from "@/server/services/public/signup";
import { notifyOwner, sendEmail } from "@/server/email/send";
import { newSignupEmail, welcomeEmail } from "@/server/email/templates";
import { publicBaseUrl } from "@/server/public/url";

export type SignupField = "restaurantName" | "name" | "email" | "password";

export interface SignupState {
  error?: string;
  fieldErrors?: Partial<Record<SignupField, string>>;
  values?: Partial<Record<Exclude<SignupField, "password">, string>>;
}

// Aynı IP'den saatte en fazla 5 restoran açılabilir (spam kiracılara karşı).
const MAX_SIGNUPS = 5;
const WINDOW_MS = 60 * 60 * 1000;

export async function signupAction(_prev: SignupState, formData: FormData): Promise<SignupState> {
  const raw = {
    restaurantName: String(formData.get("restaurantName") ?? ""),
    name: String(formData.get("name") ?? ""),
    email: String(formData.get("email") ?? ""),
    password: String(formData.get("password") ?? ""),
  };
  const values = { restaurantName: raw.restaurantName, name: raw.name, email: raw.email };

  // Bot tuzağı: insanlara görünmeyen alan doluysa sessizce reddet
  if (String(formData.get("website") ?? "") !== "") return { error: "Kayıt tamamlanamadı.", values };

  const parsed = signupSchema.safeParse(raw);
  if (!parsed.success) {
    const fieldErrors: SignupState["fieldErrors"] = {};
    for (const issue of parsed.error.issues) {
      const f = issue.path[0] as SignupField;
      fieldErrors[f] ??= issue.message;
    }
    return { fieldErrors, values };
  }

  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ?? "yerel";
  const key = `signup:${ip}`;
  if (isRateLimited(key, MAX_SIGNUPS, WINDOW_MS)) {
    return { error: "Bu bağlantıdan çok fazla kayıt yapıldı. Lütfen bir saat sonra tekrar deneyin.", values };
  }

  let created: Awaited<ReturnType<typeof signupRestaurant>>;
  try {
    created = await signupRestaurant(parsed.data);
  } catch (error) {
    if (error instanceof AppError) {
      return error.message.includes("e-posta")
        ? { fieldErrors: { email: error.message }, values }
        : { error: error.message, values };
    }
    throw error;
  }
  recordHit(key);

  // Bildirimler yanıttan sonra gider: kullanıcı e-posta servisini beklemez, hata kaydı bozmaz
  const baseUrl = publicBaseUrl(`http://${(await headers()).get("host") ?? "localhost:3000"}`);
  after(async () => {
    await notifyOwner(newSignupEmail({ ...created, adminName: created.name, adminEmail: created.email, baseUrl, at: new Date() }));
    await sendEmail({ to: created.email, ...welcomeEmail({ ...created, baseUrl }) });
  });

  // Yeni hesapla oturum aç ve panele götür (signIn başarıda yönlendirme fırlatır)
  await signIn("credentials", { email: parsed.data.email, password: parsed.data.password, redirectTo: "/panel" });
  return {};
}
