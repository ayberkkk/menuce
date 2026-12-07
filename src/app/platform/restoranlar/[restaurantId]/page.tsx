import type { Metadata } from "next";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/app/page-header";
import { requireSuperAdmin } from "@/server/auth/session";
import { orNotFound } from "@/server/page";
import { getRestaurant } from "@/server/services/platform/restaurants";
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

export default async function RestaurantPage({
  params,
}: PageProps<"/platform/restoranlar/[restaurantId]">) {
  const { restaurantId } = await params;
  const ctx = await requireSuperAdmin();
  const r = await orNotFound(getRestaurant(ctx, restaurantId));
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
