import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/app/page-header";
import { requireRestaurantAdmin } from "@/server/auth/session";
import { orNotFound } from "@/server/page";
import { getBranch } from "@/server/services/branch";
import { BranchTabs } from "./branch-tabs";

export default async function BranchLayout({ children, params }: LayoutProps<"/panel/subeler/[branchId]">) {
  const { branchId } = await params;
  const ctx = await requireRestaurantAdmin();
  const branch = await orNotFound(getBranch(ctx, branchId));
  return (
    <>
      <PageHeader
        title={branch.name}
        back={{ href: "/panel/subeler", label: "Şubeler" }}
        description={
          <span className="flex flex-wrap items-center gap-2">
            {branch.address}
            {!branch.isActive && <Badge variant="secondary">Pasif</Badge>}
          </span>
        }
      />
      <BranchTabs branchId={branch.id} />
      <div className="pt-6">{children}</div>
    </>
  );
}
