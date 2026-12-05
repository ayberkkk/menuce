import type { Metadata } from "next";
import Link from "next/link";
import { Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState, PageHeader } from "@/components/app/page-header";
import { requireSuperAdmin } from "@/server/auth/session";
import { listRestaurants, platformSummary } from "@/server/services/platform/restaurants";

export const metadata: Metadata = { title: "Platform" };

const dateFmt = new Intl.DateTimeFormat("tr-TR", { dateStyle: "medium", timeZone: "Europe/Istanbul" });
const numFmt = new Intl.NumberFormat("tr-TR");

export default async function PlatformPage() {
  const ctx = await requireSuperAdmin();
  const [summary, restaurants] = await Promise.all([platformSummary(ctx), listRestaurants(ctx)]);
  const stats = [
    { label: "Aktif restoran", value: `${summary.activeRestaurants} / ${summary.totalRestaurants}` },
    { label: "Aktif şube", value: numFmt.format(summary.branches) },
    { label: "Bugünkü sipariş", value: numFmt.format(summary.ordersToday) },
    { label: "Bu ayki sipariş", value: numFmt.format(summary.ordersMonth) },
    { label: "Toplam sipariş", value: numFmt.format(summary.ordersTotal) },
  ];
  return (
    <>
      <PageHeader
        title="Platform özeti"
        actions={
          <Button size="lg" nativeButton={false} render={<Link href="/platform/restoranlar/yeni" />}>
            <Plus />
            Restoran ekle
          </Button>
        }
      />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {stats.map((s) => (
          <div key={s.label} className="rounded-xl border bg-card p-4">
            <div className="text-2xl font-semibold tabular-nums">{s.value}</div>
            <div className="text-sm text-muted-foreground">{s.label}</div>
          </div>
        ))}
      </div>
      <h2 className="mt-10 mb-3 text-lg font-semibold">Restoranlar</h2>
      {restaurants.length === 0 && <EmptyState>Henüz restoran yok.</EmptyState>}
      <div className="divide-y rounded-xl border bg-card">
        {restaurants.map((r) => (
          <Link
            key={r.id}
            href={`/platform/restoranlar/${r.id}`}
            className="flex flex-wrap items-center gap-3 p-4 transition hover:bg-muted/50"
          >
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="font-medium">{r.name}</span>
                {!r.isActive && <Badge variant="secondary">Pasif</Badge>}
              </div>
              <div className="text-sm text-muted-foreground">
                {r.slug} · {dateFmt.format(r.createdAt)}
              </div>
            </div>
            <span className="text-sm text-muted-foreground">
              {r._count.branches} şube · {r._count.users} kullanıcı
            </span>
          </Link>
        ))}
      </div>
    </>
  );
}
