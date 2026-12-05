import type { Metadata } from "next";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { EmptyState, PageHeader } from "@/components/app/page-header";
import { requireRestaurantAdmin } from "@/server/auth/session";
import { listBranches } from "@/server/services/branch";
import { listMenus } from "@/server/services/menu";
import { NewBranchDialog } from "./new-branch-dialog";

export const metadata: Metadata = { title: "Şubeler" };

export default async function BranchesPage() {
  const ctx = await requireRestaurantAdmin();
  const [branches, menus] = await Promise.all([listBranches(ctx), listMenus(ctx)]);
  return (
    <>
      <PageHeader
        title="Şubeler ve masalar"
        actions={<NewBranchDialog menus={menus.map((m) => ({ id: m.id, name: m.name }))} />}
      />
      {branches.length === 0 && <EmptyState>Henüz şube yok. İlk şubenizi ekleyin.</EmptyState>}
      <div className="grid gap-3 sm:grid-cols-2">
        {branches.map((b) => (
          <Link key={b.id} href={`/panel/subeler/${b.id}`} className="rounded-xl border bg-card p-5 transition hover:bg-muted/50">
            <div className="flex items-start justify-between gap-2">
              <h2 className="text-lg font-semibold">{b.name}</h2>
              {!b.isActive && <Badge variant="secondary">Pasif</Badge>}
            </div>
            {b.address && <p className="mt-1 text-sm text-muted-foreground">{b.address}</p>}
            <p className="mt-3 text-sm">
              Menü: {b.menu.name}
              {b.menu._count.branches > 1 ? " (paylaşılan)" : " (şubeye özel)"}
            </p>
            <p className="text-sm text-muted-foreground">
              {b._count.tables} masa · {b._count.memberships} personel görevi
            </p>
          </Link>
        ))}
      </div>
    </>
  );
}
