import type { Metadata } from "next";
import { AppHeader, ComingSoon } from "@/components/app/app-header";
import { requireBranchRole } from "@/server/auth/session";

export const metadata: Metadata = { title: "Garson" };

export default async function WaiterPage({ params }: PageProps<"/sube/[branchId]/garson">) {
  const { branchId } = await params;
  const { ctx, branch } = await requireBranchRole(branchId, ["WAITER"]);
  return (
    <>
      <AppHeader title="Garson" subtitle={branch.name} userName={ctx.name} />
      <ComingSoon>Masa planı ve sipariş ekranı (d) aşamasında gelecek.</ComingSoon>
    </>
  );
}
