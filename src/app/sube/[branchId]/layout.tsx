import { BranchShell } from "@/components/branch/branch-shell";
import { BRANCH_ROLE_LABEL, BRANCH_ROLE_PATH, BRANCH_ROLES, branchRolesFor, isRestaurantAdmin } from "@/server/auth/permissions";
import { requireBranchRole } from "@/server/auth/session";

/** Garson, kasa ve mutfak ekranlarının ortak çerçevesi: şube adı, ekran geçişi, canlı bağlantı. */
export default async function BranchLayout({ children, params }: LayoutProps<"/sube/[branchId]">) {
  const { branchId } = await params;
  const { ctx, branch } = await requireBranchRole(branchId, [...BRANCH_ROLES]);
  const roles = branchRolesFor(ctx, branch.id);
  const screens = BRANCH_ROLES.filter((r) => roles.includes(r)).map((r) => ({ key: BRANCH_ROLE_PATH[r], label: BRANCH_ROLE_LABEL[r] }));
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
