import type { Metadata } from "next";
import { PageHeader } from "@/components/app/page-header";
import { requireRestaurantAdmin } from "@/server/auth/session";
import { getRestaurantSettings } from "@/server/services/restaurant";
import { SettingsForm } from "./settings-form";

export const metadata: Metadata = { title: "Restoran ayarları" };

export default async function SettingsPage() {
  const ctx = await requireRestaurantAdmin();
  const settings = await getRestaurantSettings(ctx);
  return (
    <>
      <PageHeader title="Restoran ayarları" description="Restoranın adı ve QR menü adresi." />
      <SettingsForm settings={settings} />
    </>
  );
}
