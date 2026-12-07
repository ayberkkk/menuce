import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/site/auth-shell";
import { getAuthContext } from "@/server/auth/session";
import { homePathFor } from "@/server/auth/permissions";
import { LoginForm } from "./login-form";

export const metadata: Metadata = {
  title: "Giriş",
  description: "Menüce yönetim paneline, garson, mutfak ve kasa ekranlarına giriş.",
  alternates: { canonical: "/giris" },
  // Giriş formu arama sonucunda işe yaramaz; bağlantıları yine de izlenir
  robots: { index: false, follow: true },
};

export default async function LoginPage() {
  const ctx = await getAuthContext();
  if (ctx) redirect(homePathFor(ctx));

  return (
    <AuthShell
      title="Tekrar hoş geldiniz"
      lead="Yönetici, garson ve kasa hesapları buradan giriş yapar."
      below={
        <>
          Restoranınız henüz Menüce&apos;de değil mi? <Link href="/kayit">Ücretsiz hesap oluşturun</Link>
        </>
      }
    >
      <LoginForm />
    </AuthShell>
  );
}
