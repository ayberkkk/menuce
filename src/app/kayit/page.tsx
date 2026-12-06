import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/site/auth-shell";
import { getAuthContext } from "@/server/auth/session";
import { homePathFor } from "@/server/auth/permissions";
import { SignupForm } from "./signup-form";

export const metadata: Metadata = { title: "Hesap oluştur" };

export default async function SignupPage() {
  const ctx = await getAuthContext();
  if (ctx) redirect(homePathFor(ctx));

  return (
    <AuthShell
      title="Restoranınızı Menüce'ye taşıyın"
      lead="İlk 7 gün ücretsiz, kredi kartı istenmez. Sonrasında aylık 249,99 TL; şube sınırı yok."
      below={
        <>
          Zaten hesabınız var mı? <Link href="/giris">Giriş yapın</Link>
        </>
      }
    >
      <SignupForm />
    </AuthShell>
  );
}
