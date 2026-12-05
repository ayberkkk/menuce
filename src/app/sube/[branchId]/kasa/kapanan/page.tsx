import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { MonoLabel, StatusBadge } from "@/components/app/page-header";
import { ClockTime } from "@/components/branch/elapsed";
import { formatKurus } from "@/lib/money";
import { requireBranchRole } from "@/server/auth/session";
import { listClosedToday } from "@/server/services/checks";
import { CashierTabs } from "../cashier-tabs";

export const metadata: Metadata = { title: "Bugün kapananlar" };

export default async function ClosedChecksPage({ params }: PageProps<"/sube/[branchId]/kasa/kapanan">) {
  const { branchId } = await params;
  const { ctx, branch } = await requireBranchRole(branchId, ["CASHIER"]);
  const checks = await listClosedToday(ctx, branch.id);
  const total = checks.reduce((s, c) => s + c.paidKurus, 0);
  return (
    <main className="flex-1 px-3 pt-5 pb-12 sm:px-5">
      <h1 className="mb-4 font-heading text-[26px] leading-tight font-bold tracking-[-0.03em]">Kasa</h1>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <CashierTabs branchId={branch.id} active="closed" closedCount={checks.length} />
        <span className="text-[13px] text-muted-foreground">
          Bugünkü tahsilat <strong className="ml-1 font-heading text-lg font-bold text-foreground tabular-nums">{formatKurus(total)}</strong>
        </span>
      </div>
      {checks.length === 0 ? (
        <p className="rounded-[10px] border border-dashed bg-card p-10 text-center text-sm text-muted-foreground">Bugün kapanan hesap yok.</p>
      ) : (
        <div className="max-w-3xl overflow-hidden rounded-[10px] border bg-card">
          <div className="flex items-center gap-3 border-b border-[#eef0f3] bg-[#fafbfc] px-4 py-2.5">
            <MonoLabel className="w-12">SAAT</MonoLabel>
            <MonoLabel className="flex-1">MASA</MonoLabel>
            <MonoLabel className="w-28 text-right">TAHSİLAT</MonoLabel>
            <span className="w-4" />
          </div>
          <ul className="divide-y divide-[#f1f2f5]">
            {checks.map((c) => (
              <li key={c.id}>
                <Link href={`/sube/${branch.id}/kasa/hesap/${c.id}`} className="flex min-h-14 items-center gap-3 px-4 py-2 hover:bg-[#fafbfc]">
                  <ClockTime at={c.closedAt} className="w-12 font-mono text-xs text-muted-foreground tabular-nums" />
                  <span className="flex flex-1 flex-wrap items-center gap-2">
                    <span className="font-semibold">Masa {c.tableName}</span>
                    {c.status === "VOIDED" && <StatusBadge tone="neutral">İptal</StatusBadge>}
                    {c.hasRefund && <StatusBadge tone="bad">İade var</StatusBadge>}
                  </span>
                  <span className="w-28 text-right font-semibold tabular-nums">{formatKurus(c.paidKurus)}</span>
                  <ChevronRight className="size-4 text-[#b9bec7]" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </main>
  );
}
