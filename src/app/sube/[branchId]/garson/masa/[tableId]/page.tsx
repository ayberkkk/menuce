import type { Metadata } from "next";
import { requireBranchRole } from "@/server/auth/session";
import { orNotFound } from "@/server/page";
import { getOrderMenu, getTableForWaiter } from "@/server/services/checks";
import { OrderScreen } from "./order-screen";

export const metadata: Metadata = { title: "Masa" };

export default async function TablePage({ params }: PageProps<"/sube/[branchId]/garson/masa/[tableId]">) {
  const { branchId, tableId } = await params;
  const { ctx, branch } = await requireBranchRole(branchId, ["WAITER"]);
  const [view, menu] = await Promise.all([orNotFound(getTableForWaiter(ctx, branch.id, tableId)), getOrderMenu(ctx, branch.id)]);
  return <OrderScreen branchId={branch.id} table={view.table} check={view.check} menu={menu} />;
}
