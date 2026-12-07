import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { logoutAction } from "@/app/giris/actions";
import { AuthShell } from "@/components/site/auth-shell";
import { formatKurus } from "@/lib/money";
import {
  MONTHLY_PRICE_KURUS,
  billingEnabled,
  daysUntil,
  formatSubscriptionDate,
} from "@/lib/subscription";
import {
  isRestaurantAdmin,
  isSubscriptionExpired,
} from "@/server/auth/permissions";
import { requireTenantAnyStatus } from "@/server/auth/session";

export const metadata: Metadata = { title: "Abonelik" };

/**
 * Abonelik durumu. Deneme veya ödenmiş süre bitince restoran kullanıcıları buraya yönlenir
 * (requireTenant). Ödeme havale/EFT ile alınır ve platform panelinden elle onaylanır;
 * ödeme bilgileri MENUCE_PAYMENT_INFO ortam değişkeninden gösterilir.
 */
export default async function SubscriptionPage() {
  const ctx = await requireTenantAnyStatus();
  // Menüce ücretsizken abonelik sayfası yok
  if (!billingEnabled()) redirect("/");
  const expired = isSubscriptionExpired(ctx);
  const admin = isRestaurantAdmin(ctx);
  const endsAt = ctx.accessUntil
    ? formatSubscriptionDate(ctx.accessUntil)
    : null;
  const daysLeft = ctx.accessUntil ? daysUntil(ctx.accessUntil) : null;
  const paymentInfo = process.env.MENUCE_PAYMENT_INFO?.trim();

  return (
    <AuthShell
      title={expired ? "Aboneliğinizin süresi doldu" : "Aboneliğiniz"}
      lead={
        expired
          ? `${ctx.restaurantName} için Menüce erişimi ${endsAt} tarihinde sona erdi. Aylık planla hemen devam edebilirsiniz.`
          : `${ctx.restaurantName} için Menüce ${endsAt} tarihine kadar açık${daysLeft ? ` (${daysLeft} gün)` : ""}.`
      }
      below={expired ? undefined : <Link href="/panel">← Panele dön</Link>}
    >
      <div className="ab-plan">
        <div className="ab-price">
          <strong>{formatKurus(MONTHLY_PRICE_KURUS)}</strong>
          <span>/ ay</span>
        </div>
        <ul>
          <li>Şube sınırı yok</li>
          <li>QR menü, masadan sipariş, garson, kasa ve mutfak ekranları</li>
          <li>Raporlar ve denetim kaydı</li>
        </ul>
      </div>
      {admin ? (
        <div className="ab-pay">
          <h2>Nasıl öderim?</h2>
          <p className="af-note">
            Ödemeyi havale/EFT ile alıyoruz. Açıklamaya restoran adınızı (
            <b>{ctx.restaurantName}</b>) yazın; ödemeniz onaylanınca hesabınız 1
            ay uzatılır ve kaldığınız yerden devam edersiniz. Verileriniz
            silinmez.
          </p>
          {paymentInfo ? (
            <pre className="ab-info">{paymentInfo}</pre>
          ) : (
            <p className="af-note">
              Ödeme bilgileri için Menüce ekibiyle iletişime geçin.
            </p>
          )}
        </div>
      ) : (
        <p className="af-note ab-pay">
          Aboneliği restoran yöneticiniz yeniler. Lütfen yöneticinizle iletişime
          geçin.
        </p>
      )}
      {expired && (
        <form action={logoutAction} className="ab-out">
          <button type="submit" className="ab-link">
            Çıkış yap
          </button>
        </form>
      )}
    </AuthShell>
  );
}
