import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight, ConciergeBell, Wallet } from "lucide-react";
import { EmptyState, MonoLabel, PageHeader, Panel, StatTile, StatusBadge } from "@/components/app/page-header";
import { requireRestaurantAdmin } from "@/server/auth/session";
import { listBranches } from "@/server/services/branch";
import { listMenus } from "@/server/services/menu";
import { NewBranchDialog } from "./new-branch-dialog";

export const metadata: Metadata = { title: "Şubeler" };

export default async function BranchesPage() {
  const ctx = await requireRestaurantAdmin();
  const [branches, menus] = await Promise.all([listBranches(ctx), listMenus(ctx)]);
  const active = branches.filter((b) => b.isActive);
  const sum = (f: (b: (typeof branches)[number]) => number) => active.reduce((t, b) => t + f(b), 0);

  return (
    <>
      <PageHeader
        title="Şubeler ve masalar"
        description="Her şubenin menüsü, masaları, QR kodu ve stok durumu."
        actions={<NewBranchDialog menus={menus.map((m) => ({ id: m.id, name: m.name }))} />}
      />

      {branches.length === 0 ? (
        <EmptyState>Henüz şube yok. İlk şubenizi ekleyin.</EmptyState>
      ) : (
        <>
          <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatTile label="Aktif şube" value={active.length} hint={branches.length > active.length ? `${branches.length - active.length} pasif` : "hepsi aktif"} />
            <StatTile label="Aktif masa" value={sum((b) => b._count.tables)} />
            <StatTile label="Şu anda açık hesap" value={sum((b) => b._count.checks)} />
            <StatTile label="Personel görevi" value={sum((b) => b._count.memberships)} hint="garson + kasa" />
          </div>

          <Panel title="Şubeler" description="Ayrıntı ve ayarlar için şubeye tıklayın">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#eef0f3] bg-[#fafbfc] text-left">
                    <th className="px-[18px] py-2.5"><MonoLabel>ŞUBE</MonoLabel></th>
                    <th className="px-3 py-2.5"><MonoLabel>MENÜ</MonoLabel></th>
                    <th className="px-3 py-2.5 text-right"><MonoLabel>MASA</MonoLabel></th>
                    <th className="px-3 py-2.5 text-right"><MonoLabel>AÇIK HESAP</MonoLabel></th>
                    <th className="px-3 py-2.5 text-right"><MonoLabel>PERSONEL</MonoLabel></th>
                    <th className="px-3 py-2.5"><MonoLabel>DURUM</MonoLabel></th>
                    <th className="px-[18px] py-2.5 text-right"><MonoLabel>EKRANLAR</MonoLabel></th>
                  </tr>
                </thead>
                <tbody>
                  {branches.map((b) => (
                    <tr key={b.id} className="group border-b border-[#f1f2f5] last:border-0 hover:bg-[#fafbfc]">
                      <td className="px-[18px] py-3">
                        <Link href={`/panel/subeler/${b.id}`} className="flex items-center gap-1 font-semibold text-foreground hover:text-iris-foreground">
                          {b.name}
                          <ChevronRight className="size-3.5 text-[#b9bec7] group-hover:text-iris" aria-hidden />
                        </Link>
                        {b.address && <span className="mt-0.5 block max-w-64 truncate text-[11px] text-muted-foreground">{b.address}</span>}
                      </td>
                      <td className="px-3 py-3">
                        <span className="block">{b.menu.name}</span>
                        <span className="text-[11px] text-muted-foreground">
                          {b.menu._count.branches > 1 ? `${b.menu._count.branches} şubede ortak` : "şubeye özel"}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums">{b._count.tables}</td>
                      <td className="px-3 py-3 text-right tabular-nums">
                        {b._count.checks > 0 ? <strong className="font-semibold text-iris-foreground">{b._count.checks}</strong> : <span className="text-[#b9bec7]">0</span>}
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums">{b._count.memberships}</td>
                      <td className="px-3 py-3">
                        <StatusBadge tone={b.isActive ? "ok" : "neutral"}>{b.isActive ? "Aktif" : "Pasif"}</StatusBadge>
                      </td>
                      <td className="px-[18px] py-3">
                        {b.isActive && (
                          <div className="flex justify-end gap-1">
                            <Link
                              href={`/sube/${b.id}/garson`}
                              className="flex items-center gap-1 rounded-[6px] border border-input bg-card px-2 py-1 text-[11px] font-semibold text-[#454c57] hover:border-[#b9b5ec]"
                            >
                              <ConciergeBell className="size-3" aria-hidden />
                              Garson
                            </Link>
                            <Link
                              href={`/sube/${b.id}/kasa`}
                              className="flex items-center gap-1 rounded-[6px] border border-input bg-card px-2 py-1 text-[11px] font-semibold text-[#454c57] hover:border-[#b9b5ec]"
                            >
                              <Wallet className="size-3" aria-hidden />
                              Kasa
                            </Link>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>
        </>
      )}
    </>
  );
}
