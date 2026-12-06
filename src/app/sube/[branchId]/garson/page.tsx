import type { Metadata } from "next";
import Link from "next/link";
import { PackageX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { requireBranchRole } from "@/server/auth/session";
import { getFloor } from "@/server/services/checks";
import { listPendingCustomerOrders } from "@/server/services/customer-orders";
import { listReadyTickets } from "@/server/services/kitchen";
import { CustomerRequests } from "./customer-requests";
import { FloorPlan } from "./floor-plan";
import { ReadyTickets } from "./ready-tickets";

export const metadata: Metadata = { title: "Masalar" };

export default async function WaiterPage({ params }: PageProps<"/sube/[branchId]/garson">) {
  const { branchId } = await params;
  const { ctx, branch } = await requireBranchRole(branchId, ["WAITER"]);
  const floor = await getFloor(ctx, branch.id);
  const requests = await listPendingCustomerOrders(ctx, branch.id);
  const ready = await listReadyTickets(ctx, branch.id);
  return (
    <main className="flex-1 px-3 pt-5 pb-12 sm:px-5">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-heading text-[26px] leading-tight font-bold tracking-[-0.03em]">Masalar</h1>
          <p className="mt-1 text-[13px] text-muted-foreground">Sipariş almak için masaya dokunun.</p>
        </div>
        <Button variant="outline" size="lg" nativeButton={false} render={<Link href={`/sube/${branch.id}/garson/stok`} />}>
          <PackageX />
          Stok durumu
        </Button>
      </div>
      <ReadyTickets tickets={ready} />
      <CustomerRequests requests={requests} canAccept />
      <FloorPlan branchId={branch.id} tables={floor.tables} qrPending={requests.map((r) => r.table.id)} />
    </main>
  );
}
