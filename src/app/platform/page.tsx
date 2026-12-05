import type { Metadata } from "next";
import Link from "next/link";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHeader, Panel, StatTile } from "@/components/app/page-header";
import { requireSuperAdmin } from "@/server/auth/session";
import { listRestaurants, platformSummary } from "@/server/services/platform/restaurants";
import { RestaurantTable } from "./restaurant-table";

export const metadata: Metadata = { title: "Platform" };

const numFmt = new Intl.NumberFormat("tr-TR");

export default async function PlatformPage() {
  const ctx = await requireSuperAdmin();
  const [summary, restaurants] = await Promise.all([platformSummary(ctx), listRestaurants(ctx)]);
  return (
    <>
      <PageHeader
        title="Platform özeti"
        description="Tüm restoranlar ve sipariş hacmi"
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
      </div>
      <Panel
        title="Son restoranlar"
        actions={
          <Button variant="outline" size="sm" nativeButton={false} render={<Link href="/platform/restoranlar" />}>
            Tümünü gör
          </Button>
        }
      >
        <RestaurantTable restaurants={restaurants.slice(0, 8)} />
      </Panel>
    </>
  );
}
