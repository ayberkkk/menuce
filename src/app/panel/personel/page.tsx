import type { Metadata } from "next";
import Link from "next/link";
import { Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState, PageHeader } from "@/components/app/page-header";
import { requireRestaurantAdmin } from "@/server/auth/session";
import { listStaff } from "@/server/services/staff";

export const metadata: Metadata = { title: "Personel" };

const ROLE = { WAITER: "Garson", CASHIER: "Kasa", KITCHEN: "Mutfak", RESTAURANT_ADMIN: "Yönetici" } as const;

export default async function StaffPage() {
  const ctx = await requireRestaurantAdmin();
  const staff = await listStaff(ctx);
  return (
    <>
      <PageHeader
        title="Personel"
        actions={
          <Button size="lg" nativeButton={false} render={<Link href="/panel/personel/yeni" />}>
            <Plus />
            Personel ekle
          </Button>
        }
      />
      {staff.length === 0 && <EmptyState>Henüz personel yok.</EmptyState>}
      <div className="divide-y rounded-xl border bg-card">
        {staff.map((u) => {
          const byBranch = new Map<string, string[]>();
          for (const m of u.memberships) {
            if (!m.branch) continue;
            const label = ROLE[m.role] + (m.role === "CASHIER" && m.canVoidAndDiscount ? " (iptal/indirim)" : "");
            byBranch.set(m.branch.name, [...(byBranch.get(m.branch.name) ?? []), label]);
          }
          return (
            <Link
              key={u.id}
              href={`/panel/personel/${u.id}`}
              className={`flex flex-wrap items-center gap-3 p-4 transition hover:bg-muted/50 ${u.isActive ? "" : "opacity-60"}`}
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">{u.name}</span>
                  {u.isAdmin && <Badge>Yönetici</Badge>}
                  {!u.isActive && <Badge variant="secondary">Pasif</Badge>}
                </div>
                <div className="text-sm text-muted-foreground">{u.email}</div>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {[...byBranch].map(([branch, roles]) => (
                  <Badge key={branch} variant="outline">
                    {branch}: {roles.join(" + ")}
                  </Badge>
                ))}
              </div>
            </Link>
          );
        })}
      </div>
    </>
  );
}
