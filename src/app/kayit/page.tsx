import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/site/auth-shell";
import { SITE } from "@/lib/site";
import { getAuthContext } from "@/server/auth/session";
import { homePathFor } from "@/server/auth/permissions";
import { SignupForm } from "./signup-form";

const SIGNUP_DESCRIPTION =
  "Menüce hesabınızı oluşturun: QR menü, masadan sipariş, garson, mutfak ve kasa ekranları dakikalar içinde hazır. 7 gün ücretsiz, kart bilgisi gerekmez.";

export const metadata: Metadata = {
  title: "Hesap oluştur",
  description: SIGNUP_DESCRIPTION,
  alternates: { canonical: "/kayit" },
  openGraph: {
    type: "website",
    siteName: SITE.name,
    locale: SITE.locale,
    url: "/kayit",
    title: `Hesap oluştur · ${SITE.name}`,
    description: SIGNUP_DESCRIPTION,
  },
  twitter: { card: "summary_large_image", title: `Hesap oluştur · ${SITE.name}`, description: SIGNUP_DESCRIPTION },
};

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
