import { BranchShell } from "@/components/branch/branch-shell";
import { branchRolesFor, isRestaurantAdmin } from "@/server/auth/permissions";
import { requireBranchRole } from "@/server/auth/session";

/** Garson ve kasa ekranlarının ortak çerçevesi: şube adı, ekran geçişi, canlı bağlantı. */
export default async function BranchLayout({ children, params }: LayoutProps<"/sube/[branchId]">) {
  const { branchId } = await params;
  const { ctx, branch } = await requireBranchRole(branchId, ["WAITER", "CASHIER"]);
  const roles = branchRolesFor(ctx, branch.id);
  const screens = [
    ...(roles.includes("WAITER") ? [{ key: "garson" as const, label: "Garson" }] : []),
    ...(roles.includes("CASHIER") ? [{ key: "kasa" as const, label: "Kasa" }] : []),
  ];
  return (
    <BranchShell
      branchId={branch.id}
      branchName={branch.name}
      restaurantName={ctx.restaurantName}
      user={{ name: ctx.name }}
      screens={screens}
      showPanel={isRestaurantAdmin(ctx)}
    >
      {children}
    </BranchShell>
  );
}
