import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { canVoidAndDiscount } from "@/server/auth/permissions";
import { requireBranchRole } from "@/server/auth/session";
import { orNotFound } from "@/server/page";
import { getCheck } from "@/server/services/checks";
import { CheckScreen } from "./check-screen";

export const metadata: Metadata = { title: "Hesap" };

export default async function CheckPage({ params }: PageProps<"/sube/[branchId]/kasa/hesap/[checkId]">) {
  const { branchId, checkId } = await params;
  const { ctx, branch } = await requireBranchRole(branchId, ["CASHIER"]);
  const check = await orNotFound(getCheck(ctx, checkId));
  if (check.branchId !== branch.id) notFound();
  return <CheckScreen branchId={branch.id} check={check} canVoid={canVoidAndDiscount(ctx, branch.id)} />;
}
