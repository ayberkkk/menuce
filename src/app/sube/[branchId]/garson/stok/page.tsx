import type { Metadata } from "next";
import { PageHeader } from "@/components/app/page-header";
import { AvailabilityList } from "@/components/app/availability-list";
import { requireBranchRole } from "@/server/auth/session";
import { getBranchAvailability } from "@/server/services/branch";

export const metadata: Metadata = { title: "Stok durumu" };

/** Garson ürünü "tükendi" yapabilir veya geri satışa alabilir; gizleme yalnızca yöneticide. */
export default async function WaiterStockPage({ params }: PageProps<"/sube/[branchId]/garson/stok">) {
  const { branchId } = await params;
  const { ctx, branch } = await requireBranchRole(branchId, ["WAITER"]);
  const data = await getBranchAvailability(ctx, branch.id);
  const categories = data.menu.categories
    .map((c) => ({ ...c, items: c.items.filter((i) => i.isVisible && i.availability !== "HIDDEN") }))
    .filter((c) => c.items.length > 0);
  return (
    <main className="w-full max-w-3xl flex-1 px-3 pt-5 pb-12 sm:px-5">
      <PageHeader
        title="Stok durumu"
        back={{ href: `/sube/${branch.id}/garson`, label: "Masalar" }}
        description={<>Tükenen ürün garson ekranında seçilemez ve QR menüde &quot;Tükendi&quot; olarak görünür.</>}
      />
      <AvailabilityList branchId={branch.id} categories={categories} canHide={false} />
    </main>
  );
}
