import type { Metadata } from "next";
import { AppHeader, ComingSoon } from "@/components/app/app-header";
import { requireBranchRole } from "@/server/auth/session";

export const metadata: Metadata = { title: "Kasa" };

export default async function CashierPage({ params }: PageProps<"/sube/[branchId]/kasa">) {
  const { branchId } = await params;
  const { ctx, branch } = await requireBranchRole(branchId, ["CASHIER"]);
  return (
    <>
      <AppHeader title="Kasa" subtitle={branch.name} userName={ctx.name} />
      <ComingSoon>Açık hesaplar ve ödeme ekranı (d) aşamasında gelecek.</ComingSoon>
    </>
  );
}
