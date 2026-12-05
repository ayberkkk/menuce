import type { Metadata } from "next";
import { PageHeader } from "@/components/app/page-header";
import { requireSuperAdmin } from "@/server/auth/session";
import { NewRestaurantForm } from "./new-restaurant-form";

export const metadata: Metadata = { title: "Restoran ekle" };

export default async function NewRestaurantPage() {
  await requireSuperAdmin();
  return (
    <>
      <PageHeader
        title="Restoran ekle"
        description="Restoran, ilk yönetici hesabı ve boş bir “Ana Menü” oluşturulur."
        back={{ href: "/platform", label: "Platform" }}
      />
      <NewRestaurantForm />
    </>
  );
}
