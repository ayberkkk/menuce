import type { Metadata } from "next";
import { PageHeader } from "@/components/app/page-header";
import { requireRestaurantAdmin } from "@/server/auth/session";
import { orNotFound } from "@/server/page";
import { listBranches } from "@/server/services/branch";
import { getStaff } from "@/server/services/staff";
import { StaffForm } from "../staff-form";
import { StaffAccount } from "./staff-account";

export const metadata: Metadata = { title: "Personel" };

export default async function StaffDetailPage({ params }: PageProps<"/panel/personel/[userId]">) {
  const { userId } = await params;
  const ctx = await requireRestaurantAdmin();
  const [staff, branches] = await Promise.all([orNotFound(getStaff(ctx, userId)), listBranches(ctx)]);
  const isSelf = staff.id === ctx.userId;
  return (
    <>
      <PageHeader title={staff.name} description={staff.email} back={{ href: "/panel/personel", label: "Personel" }} />
      <div className="flex flex-col gap-6">
        <StaffForm
          branches={branches.map((b) => ({ id: b.id, name: b.name, isActive: b.isActive }))}
          initial={staff}
          isSelf={isSelf}
        />
        <StaffAccount userId={staff.id} isActive={staff.isActive} isSelf={isSelf} />
      </div>
    </>
  );
}
