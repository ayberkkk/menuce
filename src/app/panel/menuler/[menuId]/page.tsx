import type { Metadata } from "next";
import { PageHeader } from "@/components/app/page-header";
import { requireRestaurantAdmin } from "@/server/auth/session";
import { orNotFound } from "@/server/page";
import { getMenuForEditor } from "@/server/services/menu";
import { MenuEditor } from "./menu-editor";
import { MenuActions } from "./menu-actions";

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
      <MenuEditor menu={menu} />
    </>
  );
}
