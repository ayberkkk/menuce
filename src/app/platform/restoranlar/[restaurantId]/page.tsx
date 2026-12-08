import type { Metadata } from "next";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/app/page-header";
import { requireSuperAdmin } from "@/server/auth/session";
import { orNotFound } from "@/server/page";
import { getRestaurant } from "@/server/services/platform/restaurants";
import { AI_FEATURES, AI_FEATURE_LABEL, VISIT_SOURCE_KEYS, restaurantFeatureUsage } from "@/server/services/platform/usage";
import { describeCampaignWindow } from "@/lib/campaign";
import { languageInfo } from "@/lib/menu-languages";
import { formatKurus } from "@/lib/money";
import {
  billingEnabled,
  extendOneMonth,
  formatSubscriptionDate,
  subscriptionState,
} from "@/lib/subscription";
import { RestaurantAdminTools } from "./restaurant-admin-tools";
import { SubscriptionCard } from "./subscription-card";

export const metadata: Metadata = { title: "Restoran" };

const numFmt = new Intl.NumberFormat("tr-TR");
const dayFmt = new Intl.DateTimeFormat("tr-TR", { dateStyle: "medium", timeZone: "UTC" });

const SOURCE_LABEL: Record<(typeof VISIT_SOURCE_KEYS)[number], string> = {
  QR: "Şube QR'ı",
  TABLE: "Masa QR'ı",
  GOOGLE: "Google",
  LINK: "Bağlantı",
};

export default async function RestaurantPage({
  params,
}: PageProps<"/platform/restoranlar/[restaurantId]">) {
  const { restaurantId } = await params;
  const ctx = await requireSuperAdmin();
  const r = await orNotFound(getRestaurant(ctx, restaurantId));
  const usage = await restaurantFeatureUsage(ctx, restaurantId);
  const pct = (n: number) => (usage.items.total ? `%${Math.round((n / usage.items.total) * 100)}` : "—");
  const sub = subscriptionState(r);
  return (
    <>
      <PageHeader
        title={r.name}
        description={
          <span className="flex items-center gap-2">
            {r.slug} {!r.isActive && <Badge variant="secondary">Pasif</Badge>}
          </span>
        }
        back={{ href: "/platform", label: "Platform" }}
      />
      <div className="grid gap-3 sm:grid-cols-3">
        {[
          ["Şube", r.branches.length],
          ["Kullanıcı", r._count.users],
          ["Toplam sipariş", r.orderCount],
        ].map(([label, value]) => (
          <div key={label} className="rounded-xl border bg-card p-4">
            <div className="text-2xl font-semibold tabular-nums">
              {numFmt.format(Number(value))}
            </div>
            <div className="text-sm text-muted-foreground">{label}</div>
          </div>
        ))}
      </div>
      <div className="mt-6 flex flex-col gap-6">
        {billingEnabled() && (
          <SubscriptionCard
            restaurantId={r.id}
            status={sub.status}
            endsAtLabel={formatSubscriptionDate(sub.endsAt)}
            daysLeft={sub.daysLeft}
            extendToLabel={formatSubscriptionDate(extendOneMonth(r))}
          />
        )}
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Menü ve özellikler</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-4 text-sm">
              <dl className="grid grid-cols-2 gap-x-4 gap-y-2">
                <dt className="text-muted-foreground">Ürün</dt>
                <dd className="text-right tabular-nums">{numFmt.format(usage.items.total)}</dd>
                <dt className="text-muted-foreground">Gizli (pasif) ürün</dt>
                <dd className="text-right tabular-nums">{numFmt.format(usage.items.hidden)}</dd>
                <dt className="text-muted-foreground">Açıklaması olan</dt>
                <dd className="text-right tabular-nums">
                  {numFmt.format(usage.items.described)} <span className="text-muted-foreground">({pct(usage.items.described)})</span>
                </dd>
                <dt className="text-muted-foreground">Çevirisi olan</dt>
                <dd className="text-right tabular-nums">
                  {numFmt.format(usage.items.translated)} <span className="text-muted-foreground">({pct(usage.items.translated)})</span>
                </dd>
              </dl>
              <div>
                <p className="mb-1.5 text-muted-foreground">Menü dilleri</p>
                <div className="flex flex-wrap gap-1.5">
                  <Badge variant="outline">Türkçe</Badge>
                  {usage.languages.map((l) => (
                    <Badge key={l} variant="outline">
                      {languageInfo(l)?.label ?? l}
                    </Badge>
                  ))}
                </div>
              </div>
              <div>
                <p className="mb-1.5 text-muted-foreground">Bağlantılar</p>
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      ["Google yorum", usage.links.google],
                      ["Yemeksepeti", usage.links.yemeksepeti],
                      ["Getir", usage.links.getir],
                      ["Trendyol Yemek", usage.links.trendyol],
                    ] as const
                  ).map(([label, on]) => (
                    <Badge key={label} variant={on ? "outline" : "secondary"}>
                      {on ? "✓" : "–"} {label}
                    </Badge>
                  ))}
                </div>
              </div>
              <div>
                <p className="mb-1.5 text-muted-foreground">Saatli fırsatlar ({usage.campaigns.length})</p>
                {usage.campaigns.length === 0 ? (
                  <p className="text-muted-foreground">Fırsat tanımlanmamış.</p>
                ) : (
                  <ul className="flex flex-col gap-1">
                    {usage.campaigns.map((c) => (
                      <li key={c.id} className="flex flex-wrap items-baseline justify-between gap-x-3">
                        <span>
                          {c.name}
                          {c.campaignLabel && <span className="text-muted-foreground"> · {c.campaignLabel}</span>}
                        </span>
                        <span className="text-xs text-muted-foreground tabular-nums">
                          {describeCampaignWindow(c)}
                          {c.campaignPriceKurus !== null && ` · ${formatKurus(c.campaignPriceKurus)}`}
                          {c.campaignOnly && " · yalnızca bu saatte"}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Son 30 gün</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-5 text-sm">
              <div>
                <p className="mb-1.5 flex items-baseline justify-between">
                  <span className="text-muted-foreground">Menü açılışı</span>
                  <strong className="text-lg tabular-nums">{numFmt.format(usage.visits.total)}</strong>
                </p>
                <ul className="flex flex-col gap-1">
                  {VISIT_SOURCE_KEYS.map((s) => (
                    <li key={s} className="flex justify-between">
                      <span>{SOURCE_LABEL[s]}</span>
                      <span className="tabular-nums">{numFmt.format(usage.visits.bySource[s])}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <p className="mb-1.5 flex items-baseline justify-between">
                  <span className="text-muted-foreground">Yapay zekâ isteği</span>
                  <strong className="text-lg tabular-nums">
                    {numFmt.format(usage.ai.total)}
                    {usage.ai.failures > 0 && <span className="ml-1.5 text-xs font-normal text-destructive">({usage.ai.failures} hata)</span>}
                  </strong>
                </p>
                <ul className="flex flex-col gap-1">
                  {AI_FEATURES.map((f) => (
                    <li key={f} className="flex justify-between">
                      <span>{AI_FEATURE_LABEL[f]}</span>
                      <span className="tabular-nums">{numFmt.format(usage.ai.byFeature[f].requests)}</span>
                    </li>
                  ))}
                </ul>
                <p className="mt-2 text-xs text-muted-foreground">
                  {usage.ai.lastDay ? `Son kullanım: ${dayFmt.format(usage.ai.lastDay)}` : "Yapay zekâyı hiç kullanmadı."}
                </p>
              </div>
            </CardContent>
          </Card>
        </div>
        <Card>
          <CardHeader>
            <CardTitle>Şubeler</CardTitle>
          </CardHeader>
          <CardContent>
            {r.branches.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Henüz şube açılmamış.
              </p>
            ) : (
              <ul className="flex flex-wrap gap-2">
                {r.branches.map((b) => (
                  <li key={b.id}>
                    <Badge variant={b.isActive ? "outline" : "secondary"}>
                      {b.name} ({b.slug})
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
        <RestaurantAdminTools
          restaurantId={r.id}
          isActive={r.isActive}
          admins={r.users}
        />
      </div>
    </>
  );
}
