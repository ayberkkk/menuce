import type { Metadata } from "next";
import Link from "next/link";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { MonoLabel, PageHeader, Panel, StatTile, StatusBadge } from "@/components/app/page-header";
import { requireSuperAdmin } from "@/server/auth/session";
import { listRestaurants, platformSummary } from "@/server/services/platform/restaurants";
import { AI_FEATURES, AI_FEATURE_LABEL, platformFeatureSummary, restaurantUsageIndex } from "@/server/services/platform/usage";
import { RestaurantTable } from "./restaurant-table";

export const metadata: Metadata = { title: "Platform" };

const numFmt = new Intl.NumberFormat("tr-TR");

export default async function PlatformPage() {
  const ctx = await requireSuperAdmin();
  const [summary, restaurants, features, usage] = await Promise.all([
    platformSummary(ctx),
    listRestaurants(ctx),
    platformFeatureSummary(ctx),
    restaurantUsageIndex(ctx),
  ]);
  const { ai, visits, adoption } = features;
  const failRate = ai.month ? Math.round((ai.monthFailures / ai.month) * 100) : 0;

  return (
    <>
      <PageHeader
        title="Platform özeti"
        description="Tüm restoranlar, sipariş hacmi ve özellik kullanımı"
        actions={
          <Button nativeButton={false} render={<Link href="/platform/restoranlar/yeni" />}>
            <Plus />
            Restoran ekle
          </Button>
        }
      />
      <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <StatTile label="Aktif restoran" value={summary.activeRestaurants} hint={`toplam ${summary.totalRestaurants}`} />
        <StatTile label="Aktif şube" value={numFmt.format(summary.branches)} />
        <StatTile label="Bugünkü sipariş" value={numFmt.format(summary.ordersToday)} hint="İstanbul saatiyle" />
        <StatTile label="Bu ayki sipariş" value={numFmt.format(summary.ordersMonth)} />
        <StatTile label="Toplam sipariş" value={numFmt.format(summary.ordersTotal)} />
        <StatTile label="Bugün menü açılışı" value={numFmt.format(visits.today)} hint="tüm QR menüler" />
        <StatTile label="Bu ay menü açılışı" value={numFmt.format(visits.month)} hint={`son 30 gün ${numFmt.format(visits.last30)}`} />
        <StatTile label="Bugün yapay zekâ" value={numFmt.format(ai.today)} hint={ai.todayFailures ? `${ai.todayFailures} hatalı` : "istek"} />
        <StatTile label="Bu ay yapay zekâ" value={numFmt.format(ai.month)} hint={ai.month ? `%${failRate} hatalı` : "istek"} />
        <StatTile label="Yapay zekâ kullanan" value={adoption.usedAi} hint="restoran, son 30 gün" />
      </div>

      <div className="mb-5 grid gap-5 lg:grid-cols-3">
        <Panel
          title="Yapay zekâ"
          description="OpenRouter, bu ay"
          actions={ai.enabled ? <StatusBadge tone="ok">Açık</StatusBadge> : <StatusBadge tone="bad">Kapalı</StatusBadge>}
          bodyClassName="flex flex-col gap-4 p-[18px] text-sm"
        >
          {!ai.enabled && (
            <p className="text-muted-foreground">
              Sunucuda <code className="font-mono text-xs">OPENROUTER_API_KEY</code> tanımlı değil; restoranlar yapay zekâ düğmelerini görmüyor.
            </p>
          )}
          <div>
            <MonoLabel>MODEL</MonoLabel>
            <p className="mt-1 font-mono text-xs break-all">{ai.model}</p>
          </div>
          <ul className="flex flex-col gap-1.5">
            {AI_FEATURES.map((f) => (
              <li key={f} className="flex items-baseline justify-between gap-3">
                <span>{AI_FEATURE_LABEL[f]}</span>
                <span className="tabular-nums">
                  {numFmt.format(ai.byFeature[f].requests)}
                  {ai.byFeature[f].failures > 0 && <span className="ml-1.5 text-xs text-destructive">({ai.byFeature[f].failures} hata)</span>}
                </span>
              </li>
            ))}
          </ul>
          {ai.monthFailures > 0 && (
            <p className="text-xs text-muted-foreground">
              Hatalar çoğunlukla ücretsiz modelin yoğunluğundan ya da günlük sınırdan gelir. Sürekli artıyorsa OpenRouter&apos;daki Activity sayfasına bakın.
            </p>
          )}
        </Panel>

        <Panel title="Özellik kullanımı" description={`${adoption.restaurants} restoran içinde`} bodyClassName="flex flex-col gap-2.5 p-[18px] text-sm">
          {(
            [
              ["Çok dilli menü", adoption.multilingual],
              ["Saatli fırsat", adoption.campaigns],
              ["Google yorum bağlantısı", adoption.googleReview],
              ["Paket servis bağlantısı", adoption.delivery],
              ["Yapay zekâ (son 30 gün)", adoption.usedAi],
            ] as const
          ).map(([label, n]) => (
            <div key={label}>
              <div className="flex items-baseline justify-between gap-3">
                <span>{label}</span>
                <span className="tabular-nums">
                  {n}
                  <span className="text-xs text-muted-foreground"> / {adoption.restaurants}</span>
                </span>
              </div>
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-[#eef0f3]" aria-hidden>
                <div className="h-full rounded-full bg-primary" style={{ width: `${adoption.restaurants ? (n / adoption.restaurants) * 100 : 0}%` }} />
              </div>
            </div>
          ))}
        </Panel>

        <Panel title="En çok kullananlar" description="Menü açılışı son 30 gün · yapay zekâ bu ay" bodyClassName="grid gap-4 p-[18px] text-sm">
          <TopList title="MENÜ AÇILIŞI" rows={visits.topRestaurants} empty="Henüz ziyaret yok." />
          <TopList title="YAPAY ZEKÂ İSTEĞİ" rows={ai.topRestaurants} empty="Henüz istek yok." />
        </Panel>
      </div>

      <Panel
        title="Son restoranlar"
        actions={
          <Button variant="outline" size="sm" nativeButton={false} render={<Link href="/platform/restoranlar" />}>
            Tümünü gör
          </Button>
        }
      >
        <RestaurantTable restaurants={restaurants.slice(0, 8)} usage={usage} />
      </Panel>
    </>
  );
}

function TopList({ title, rows, empty }: { title: string; rows: { id: string; name: string; count: number }[]; empty: string }) {
  return (
    <div>
      <MonoLabel>{title}</MonoLabel>
      {rows.length === 0 ? (
        <p className="mt-1.5 text-xs text-muted-foreground">{empty}</p>
      ) : (
        <ol className="mt-1.5 flex flex-col gap-1">
          {rows.map((r) => (
            <li key={r.id} className="flex items-baseline justify-between gap-3">
              <Link href={`/platform/restoranlar/${r.id}`} className="truncate hover:underline">
                {r.name}
              </Link>
              <span className="tabular-nums">{numFmt.format(r.count)}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
