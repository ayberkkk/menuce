import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AppHeader } from "@/components/app/app-header";
import { requireTenant } from "@/server/auth/session";
import { branchRolesFor, isRestaurantAdmin, staffBranchIds } from "@/server/auth/permissions";
import { withTenant } from "@/server/db/tenant";

export const metadata: Metadata = { title: "Ekran seç" };

const ROLE_LABEL = { WAITER: "Garson", CASHIER: "Kasa" } as const;
const ROLE_PATH = { WAITER: "garson", CASHIER: "kasa" } as const;

/** Birden fazla şube/rolü olan personel için ekran seçimi. */
export default async function SelectPage() {
  const ctx = await requireTenant();
  if (isRestaurantAdmin(ctx)) redirect("/panel");

  const ids = staffBranchIds(ctx);
  const branches = await withTenant(ctx, (db) =>
    db.branch.findMany({
      where: { id: { in: ids }, isActive: true },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
  );

  return (
    <>
      <AppHeader title="Ekran seç" subtitle={ctx.restaurantName} userName={ctx.name} />
      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-6 p-4">
        {branches.length === 0 && (
          <p className="rounded-xl border border-dashed p-8 text-center text-muted-foreground">
            Aktif bir şubede göreviniz yok. Restoran yöneticinizle görüşün.
          </p>
        )}
        {branches.map((b) => (
          <section key={b.id} className="flex flex-col gap-3">
            <h2 className="text-lg font-semibold">{b.name}</h2>
            <div className="grid grid-cols-2 gap-3">
              {branchRolesFor(ctx, b.id).map((role) => (
                <Link
                  key={role}
                  href={`/sube/${b.id}/${ROLE_PATH[role]}`}
                  className="flex h-24 items-center justify-center rounded-xl border bg-card text-xl font-medium shadow-sm transition hover:bg-muted active:scale-[0.98]"
                >
                  {ROLE_LABEL[role]}
                </Link>
              ))}
            </div>
          </section>
        ))}
      </main>
    </>
  );
}
