import type { Metadata } from "next";
import { requireRestaurantAdmin } from "@/server/auth/session";
import { orNotFound } from "@/server/page";
import { getBranch } from "@/server/services/branch";
import { listMenus } from "@/server/services/menu";
import { getBranchQrInfo } from "@/server/services/qr";
import { publicBaseUrl, publicMenuPath } from "@/server/public/url";
import { QrCard } from "./qr-card";
import { BranchSettings } from "./branch-settings";

export const metadata: Metadata = { title: "Şube" };

export default async function BranchPage({ params }: PageProps<"/panel/subeler/[branchId]">) {
  const { branchId } = await params;
  const ctx = await requireRestaurantAdmin();
  const [branch, menus, qr] = await Promise.all([
    orNotFound(getBranch(ctx, branchId)),
    listMenus(ctx),
    orNotFound(getBranchQrInfo(ctx, branchId)),
  ]);
  const publicUrl = publicBaseUrl() + publicMenuPath(qr.restaurantSlug, qr.branchSlug);
  return (
    <BranchSettings
      branch={{
        id: branch.id,
        name: branch.name,
        slug: branch.slug,
        address: branch.address,
        isActive: branch.isActive,
        qrOrdering: branch.qrOrdering,
        info: {
          phone: branch.phone ?? "",
          openingHours: branch.openingHours ?? "",
          wifiName: branch.wifiName ?? "",
          wifiPassword: branch.wifiPassword ?? "",
        },
        menu: { id: branch.menu.id, name: branch.menu.name },
        sharedWith: branch.menuSharedWith.map((b) => b.name),
      }}
      menus={menus.map((m) => ({ id: m.id, name: m.name }))}
      qr={<QrCard branchId={branch.id} publicUrl={publicUrl} tableCount={qr.tables.length} isActive={branch.isActive} />}
    />
  );
}
