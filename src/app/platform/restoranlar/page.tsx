import type { Metadata } from "next";
import Link from "next/link";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHeader, Panel } from "@/components/app/page-header";
import { requireSuperAdmin } from "@/server/auth/session";
import { listRestaurants } from "@/server/services/platform/restaurants";
import { restaurantUsageIndex } from "@/server/services/platform/usage";
import { RestaurantTable } from "../restaurant-table";

export const metadata: Metadata = { title: "Restoranlar" };

export default async function RestaurantsPage() {
  const ctx = await requireSuperAdmin();
  const [restaurants, usage] = await Promise.all([listRestaurants(ctx), restaurantUsageIndex(ctx)]);
  return (
    <>
      <PageHeader
        title="Restoranlar"
        description={`${restaurants.length} restoran`}
        actions={
          <Button nativeButton={false} render={<Link href="/platform/restoranlar/yeni" />}>
            <Plus />
            Restoran ekle
          </Button>
        }
      />
      <Panel>
        <RestaurantTable restaurants={restaurants} usage={usage} />
      </Panel>
    </>
  );
}
