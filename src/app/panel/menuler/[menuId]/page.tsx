import type { Metadata } from "next";
import { PageHeader } from "@/components/app/page-header";
import { requireRestaurantAdmin } from "@/server/auth/session";
import { orNotFound } from "@/server/page";
import { getMenuForEditor } from "@/server/services/menu";
import { MenuEditor } from "./menu-editor";
import { MenuActions } from "./menu-actions";
import { MenuTools } from "./menu-tools";
import { aiEnabled } from "@/server/ai/openrouter";

export const metadata: Metadata = { title: "Menü düzenle" };

export default async function MenuPage({ params }: PageProps<"/panel/menuler/[menuId]">) {
  const { menuId } = await params;
  const ctx = await requireRestaurantAdmin();
  const menu = await orNotFound(getMenuForEditor(ctx, menuId));
  const branchNames = menu.branches.map((b) => b.name).join(", ");
  return (
    <>
      <PageHeader
        title={menu.name}
        back={{ href: "/panel/menuler", label: "Menüler" }}
        description={
          menu.branches.length === 0
            ? "Bu menü henüz hiçbir şubede kullanılmıyor."
            : menu.branches.length === 1
              ? `${branchNames} şubesinde kullanılıyor.`
              : `${branchNames} şubelerinde kullanılıyor. Yaptığınız değişiklikler bu şubelerin hepsine yansır.`
        }
        actions={<MenuActions menuId={menu.id} name={menu.name} inUse={menu.branches.length > 0} />}
      />
      <MenuTools
        menuId={menu.id}
        ai={aiEnabled()}
        missingDescriptions={menu.categories.reduce((n, c) => n + c.items.filter((i) => !i.description).length, 0)}
      />
      <MenuEditor menu={menu} ai={aiEnabled()} />
    </>
  );
}
