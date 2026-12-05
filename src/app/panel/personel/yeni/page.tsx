import type { Metadata } from "next";
import { PageHeader } from "@/components/app/page-header";
import { requireRestaurantAdmin } from "@/server/auth/session";
import { listBranches } from "@/server/services/branch";
import { StaffForm } from "../staff-form";

export const metadata: Metadata = { title: "Personel ekle" };

export default async function NewStaffPage() {
  const ctx = await requireRestaurantAdmin();
  const branches = await listBranches(ctx);
  return (
    <>
      <PageHeader title="Personel ekle" back={{ href: "/panel/personel", label: "Personel" }} />
      <StaffForm branches={branches.map((b) => ({ id: b.id, name: b.name, isActive: b.isActive }))} />
    </>
  );
}
