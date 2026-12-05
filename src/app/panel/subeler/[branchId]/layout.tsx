import Link from "next/link";
import { ConciergeBell, Wallet } from "lucide-react";
import { PageHeader, StatusBadge } from "@/components/app/page-header";
import { requireRestaurantAdmin } from "@/server/auth/session";
import { orNotFound } from "@/server/page";
import { getBranch } from "@/server/services/branch";
import { BranchTabs } from "./branch-tabs";

const screenLink =
  "inline-flex h-[34px] items-center gap-1.5 rounded-[7px] border border-input bg-card px-3 text-[13px] font-semibold hover:border-[#b9b5ec] hover:bg-[#fbfbff]";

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
            <StatusBadge tone={branch.isActive ? "ok" : "neutral"}>{branch.isActive ? "Aktif" : "Pasif"}</StatusBadge>
            {branch.address}
          </span>
        }
        actions={
          branch.isActive ? (
            <>
              <Link href={`/sube/${branch.id}/garson`} className={screenLink}>
                <ConciergeBell className="size-4 text-iris" aria-hidden />
                Garson ekranı
              </Link>
              <Link href={`/sube/${branch.id}/kasa`} className={screenLink}>
                <Wallet className="size-4 text-iris" aria-hidden />
                Kasa ekranı
              </Link>
            </>
          ) : undefined
        }
      />
      <BranchTabs branchId={branch.id} />
      <div className="pt-6">{children}</div>
    </>
  );
}
