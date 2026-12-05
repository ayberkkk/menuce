import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { MonoLabel, PageHeader, Panel, StatTile, StatusBadge } from "@/components/app/page-header";
import { requireRestaurantAdmin } from "@/server/auth/session";
import { formatKurus } from "@/lib/money";
import { istanbulIsoDate } from "@/lib/time";
import { getTodaySummary } from "@/server/services/reports";
import { getDashboard } from "@/server/services/restaurant";

export const metadata: Metadata = { title: "Yönetim paneli" };

export default async function PanelPage() {
  const ctx = await requireRestaurantAdmin();
  const { counts, branches } = await getDashboard(ctx);
  const today = await getTodaySummary(ctx, istanbulIsoDate());
  const openTotal = branches.reduce((s, b) => s + b.openChecks, 0);
  return (
    <>
      <PageHeader title={`Hoş geldiniz, ${ctx.name.split(" ")[0]}`} description={`${ctx.restaurantName} · genel bakış`} />
      <div className="mb-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="Bugünkü ciro" value={formatKurus(today.revenueKurus)} hint={`${today.closedChecks} kapanan hesap`} href="/panel/raporlar" />
        <StatTile label="Açık masa" value={openTotal} hint="şu anda" href="/panel/subeler" />
        <StatTile label="Bugün ortalama hesap" value={formatKurus(today.averageCheckKurus)} href="/panel/raporlar" />
        <StatTile
          label="Bugün iptal / iade"
          value={formatKurus(today.voidedItemsKurus + today.refundKurus)}
          hint={`indirim ${formatKurus(today.discountKurus)}`}
          href="/panel/denetim"
        />
      </div>
      <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <StatTile label="Şube" value={counts.branches} href="/panel/subeler" />
        <StatTile label="Menü" value={counts.menus} href="/panel/menuler" />
        <StatTile label="Ürün" value={counts.items} hint="tüm menülerde" href="/panel/menuler" />
        <StatTile label="Aktif personel" value={counts.staff} href="/panel/personel" />
        <StatTile label="Masa" value={counts.tables} hint="aktif" href="/panel/subeler" />
      </div>

      <Panel title="Şubeler" description="Menü ataması, masa sayısı ve anlık açık hesaplar">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#eef0f3] bg-[#fafbfc] text-left">
                <th className="px-[18px] py-2.5"><MonoLabel>ŞUBE</MonoLabel></th>
                <th className="px-[18px] py-2.5"><MonoLabel>MENÜ</MonoLabel></th>
                <th className="px-[18px] py-2.5 text-right"><MonoLabel>MASA</MonoLabel></th>
                <th className="px-[18px] py-2.5 text-right"><MonoLabel>AÇIK HESAP</MonoLabel></th>
                <th className="px-[18px] py-2.5"><MonoLabel>DURUM</MonoLabel></th>
                <th className="w-8" />
              </tr>
            </thead>
            <tbody>
              {branches.map((b) => (
                <tr key={b.id} className="group relative border-b border-[#f1f2f5] last:border-0 hover:bg-[#fafaff]">
                  <td className="px-[18px] py-3 font-semibold">
                    <Link href={`/panel/subeler/${b.id}`} className="after:absolute after:inset-0">
                      {b.name}
                    </Link>
                  </td>
                  <td className="px-[18px] py-3 text-muted-foreground">{b.menu.name}</td>
                  <td className="px-[18px] py-3 text-right tabular-nums">{b._count.tables}</td>
                  <td className="px-[18px] py-3 text-right tabular-nums">{b.openChecks}</td>
                  <td className="px-[18px] py-3">
                    {b.isActive ? <StatusBadge tone="ok">Aktif</StatusBadge> : <StatusBadge>Pasif</StatusBadge>}
                  </td>
                  <td className="pr-4 text-muted-foreground">
                    <ChevronRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {branches.length === 0 && <p className="px-[18px] py-10 text-center text-xs text-muted-foreground">Henüz şube yok.</p>}
      </Panel>
    </>
  );
}
