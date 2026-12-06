import type { Metadata } from "next";
import { requireBranchRole } from "@/server/auth/session";
import { listKitchenTickets } from "@/server/services/kitchen";
import { KitchenBoard } from "./kitchen-board";

export const metadata: Metadata = { title: "Mutfak" };

export default async function KitchenPage({ params }: PageProps<"/sube/[branchId]/mutfak">) {
  const { branchId } = await params;
  const { ctx, branch } = await requireBranchRole(branchId, ["KITCHEN"]);
  const tickets = await listKitchenTickets(ctx, branch.id);
  return (
    <main className="flex flex-1 flex-col px-3 pt-4 pb-10 sm:px-5">
      <KitchenBoard tickets={tickets} />
    </main>
  );
}
