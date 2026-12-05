import type { Metadata } from "next";
import { requireBranchRole } from "@/server/auth/session";
import { listOpenChecks } from "@/server/services/checks";
import { CashierTabs } from "./cashier-tabs";
import { OpenChecks } from "./open-checks";

export const metadata: Metadata = { title: "Kasa" };

export default async function CashierPage({ params }: PageProps<"/sube/[branchId]/kasa">) {
  const { branchId } = await params;
  const { ctx, branch } = await requireBranchRole(branchId, ["CASHIER"]);
  const checks = await listOpenChecks(ctx, branch.id);
  return (
    <main className="flex-1 px-3 pt-5 pb-12 sm:px-5">
      <h1 className="mb-4 font-heading text-[26px] leading-tight font-bold tracking-[-0.03em]">Kasa</h1>
      <OpenChecks branchId={branch.id} checks={checks} tabs={<CashierTabs branchId={branch.id} active="open" openCount={checks.length} />} />
    </main>
  );
}
