import type { Metadata } from "next";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/app/page-header";
import { requireRestaurantAdmin } from "@/server/auth/session";
import { getDashboard } from "@/server/services/restaurant";

export const metadata: Metadata = { title: "Yönetim paneli" };

export default async function PanelPage() {
  const ctx = await requireRestaurantAdmin();
  const { counts, branches } = await getDashboard(ctx);
  const stats = [
    { label: "Şube", value: counts.branches, href: "/panel/subeler" },
    { label: "Menü", value: counts.menus, href: "/panel/menuler" },
    { label: "Ürün", value: counts.items, href: "/panel/menuler" },
    { label: "Aktif personel", value: counts.staff, href: "/panel/personel" },
    { label: "Masa", value: counts.tables, href: "/panel/subeler" },
  ];
  return (
    <>
      <PageHeader title={`Hoş geldiniz, ${ctx.name.split(" ")[0]}`} description={ctx.restaurantName} />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {stats.map((s) => (
          <Link key={s.label} href={s.href} className="rounded-xl border bg-card p-4 transition hover:bg-muted/50">
            <div className="text-3xl font-semibold tabular-nums">{s.value}</div>
            <div className="text-sm text-muted-foreground">{s.label}</div>
          </Link>
        ))}
      </div>
      <h2 className="mt-10 mb-3 text-lg font-semibold">Şubeler</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        {branches.map((b) => (
          <Card key={b.id}>
            <CardHeader>
              <CardTitle className="flex items-center justify-between gap-2">
                <Link href={`/panel/subeler/${b.id}`} className="hover:underline">
                  {b.name}
                </Link>
                {!b.isActive && <Badge variant="secondary">Pasif</Badge>}
              </CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-1 text-sm text-muted-foreground">
              <span>Menü: {b.menu.name}</span>
              <span>
                {b._count.tables} masa · {b.openChecks} açık hesap
              </span>
            </CardContent>
          </Card>
        ))}
      </div>
      <p className="mt-10 text-sm text-muted-foreground">Ciro ve satış raporları (e) aşamasında eklenecek.</p>
    </>
  );
}
