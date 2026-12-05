import type { Metadata } from "next";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { EmptyState, PageHeader } from "@/components/app/page-header";
import { requireRestaurantAdmin } from "@/server/auth/session";
import { listMenus } from "@/server/services/menu";
import { NewMenuDialog } from "./new-menu-dialog";

export const metadata: Metadata = { title: "Menüler" };

export default async function MenusPage() {
  const ctx = await requireRestaurantAdmin();
  const menus = await listMenus(ctx);
  return (
    <>
      <PageHeader
        title="Menüler"
        description="Aynı menüyü kullanan şubeler aynı kaydı paylaşır; bir menüde yaptığınız değişiklik o menüyü kullanan tüm şubelere yansır."
        actions={<NewMenuDialog menus={menus.map((m) => ({ id: m.id, name: m.name }))} />}
      />
      {menus.length === 0 && <EmptyState>Henüz menü yok.</EmptyState>}
      <div className="grid gap-3 sm:grid-cols-2">
        {menus.map((m) => (
          <Link key={m.id} href={`/panel/menuler/${m.id}`} className="rounded-xl border bg-card p-5 transition hover:bg-muted/50">
            <div className="flex items-start justify-between gap-2">
              <h2 className="text-lg font-semibold">{m.name}</h2>
              {m.branches.length > 1 && <Badge>Paylaşılan</Badge>}
              {m.branches.length === 0 && <Badge variant="secondary">Kullanılmıyor</Badge>}
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              {m._count.categories} kategori · {m.itemCount} ürün
            </p>
            <p className="mt-3 text-sm">
              {m.branches.length > 0 ? `Şubeler: ${m.branches.map((b) => b.name).join(", ")}` : "Hiçbir şubeye bağlı değil"}
            </p>
          </Link>
        ))}
      </div>
    </>
  );
}
