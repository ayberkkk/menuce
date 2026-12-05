import type { Metadata } from "next";
import { requireRestaurantAdmin } from "@/server/auth/session";
import { orNotFound } from "@/server/page";
import { getBranchAvailability } from "@/server/services/branch";
import { AvailabilityList } from "@/components/app/availability-list";

export const metadata: Metadata = { title: "Stok durumu" };

export default async function StockPage({ params }: PageProps<"/panel/subeler/[branchId]/stok">) {
  const { branchId } = await params;
  const ctx = await requireRestaurantAdmin();
  const data = await orNotFound(getBranchAvailability(ctx, branchId));
  return (
    <>
      <p className="mb-5 max-w-3xl rounded-[10px] border bg-card px-4 py-3 text-xs leading-relaxed text-muted-foreground">
        Menüyü kopyalamadan, yalnızca bu şube için ürünü <strong className="text-[#b4771c]">tükendi</strong> (QR menüde etiketle görünür,
        sipariş alınmaz) veya <strong className="text-foreground">gizli</strong> (bu şubede hiç görünmez) yapabilirsiniz.
      </p>
      <div className="max-w-3xl">
        <AvailabilityList branchId={data.id} categories={data.menu.categories} canHide />
      </div>
    </>
  );
}
