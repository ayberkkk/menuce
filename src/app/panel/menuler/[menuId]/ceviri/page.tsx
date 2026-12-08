import type { Metadata } from "next";
import { PageHeader } from "@/components/app/page-header";
import { requireRestaurantAdmin } from "@/server/auth/session";
import { aiEnabled } from "@/server/ai/openrouter";
import { orNotFound } from "@/server/page";
import { getMenuForTranslation } from "@/server/services/menu-content";
import { TranslationEditor } from "./translation-editor";

export const metadata: Metadata = { title: "Menü çevirileri" };

export default async function TranslationPage({ params }: PageProps<"/panel/menuler/[menuId]/ceviri">) {
  const { menuId } = await params;
  const ctx = await requireRestaurantAdmin();
  const menu = await orNotFound(getMenuForTranslation(ctx, menuId));
  return (
    <>
      <PageHeader
        title="Çeviriler"
        back={{ href: `/panel/menuler/${menu.id}`, label: menu.name }}
        description="Misafir QR menüde dilini seçer; telefonunun dili menüde varsa o dil kendiliğinden açılır. Çevirisi olmayan ürün Türkçe görünür."
      />
      <TranslationEditor menu={menu} ai={aiEnabled()} />
    </>
  );
}
