"use server";

import { headers } from "next/headers";
import { AuthError } from "next-auth";
import { z } from "zod";
import { signIn, signOut } from "@/auth";
import { normalizeEmail } from "@/lib/password";
import { isRateLimited, recordHit, resetHits } from "@/lib/rate-limit";

export interface LoginState {
  error?: string;
  email?: string;
}

const loginSchema = z.object({
  email: z.email("Geçerli bir e-posta adresi girin").max(254),
  password: z.string().min(1, "Şifrenizi girin").max(200),
});

const MAX_FAILURES = 5;
const WINDOW_MS = 15 * 60 * 1000;

export async function loginAction(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  const rawEmail = String(formData.get("email") ?? "");
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Geçersiz giriş", email: rawEmail };
  }

  const email = normalizeEmail(parsed.data.email);
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ?? "yerel";
  const key = `login:${email}:${ip}`;
  if (isRateLimited(key, MAX_FAILURES, WINDOW_MS)) {
    return { error: "Çok fazla hatalı deneme. Lütfen 15 dakika sonra tekrar deneyin.", email };
  }

  try {
    await signIn("credentials", { email, password: parsed.data.password, redirectTo: "/" });
  } catch (error) {
    if (error instanceof AuthError) {
      recordHit(key);
      return { error: "E-posta veya şifre hatalı.", email };
    }
    // Başarılı girişte signIn yönlendirme için hata fırlatır; onu olduğu gibi bırak.
    resetHits(key);
    throw error;
  }
  return {};
}

export async function logoutAction() {
  await signOut({ redirectTo: "/giris" });
}
