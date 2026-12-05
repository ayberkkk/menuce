"use client";

import { useState } from "react";
import Link from "next/link";
import { BellRing, Clock } from "lucide-react";
import { Elapsed } from "@/components/branch/elapsed";
import { formatKurus } from "@/lib/money";
import { cn } from "@/lib/utils";
import type { FloorTable } from "@/server/services/checks";

/** Masa durumları: renk her zaman yazılı etiketle birlikte (renk tek başına bilgi taşımaz). */
const STATE = {
  empty: {
    label: "Boş",
    card: "border-border bg-card hover:border-[#c9ccd3]",
    tag: "bg-[#f1f2f4] text-[#7a828d]",
    dot: "bg-[#b9bec7]",
  },
  OPEN: {
    label: "Dolu",
    card: "border-[#cfcbf7] bg-iris-soft hover:border-iris",
    tag: "bg-iris text-white",
    dot: "bg-iris",
  },
  BILL_REQUESTED: {
    label: "Hesap istendi",
    card: "border-[#f2c879] bg-[#fff7e8] hover:border-[#e6a33a]",
    tag: "bg-[#e6a33a] text-white",
    dot: "bg-[#e6a33a]",
  },
} as const;

type StateKey = keyof typeof STATE;

export function FloorPlan({
  branchId,
  tables,
  qrPending = [],
}: {
  branchId: string;
  tables: FloorTable[];
  /** QR siparişi onay bekleyen masaların kimlikleri */
  qrPending?: string[];
}) {
  const sections = [...new Set(tables.map((t) => t.section))];
  const [section, setSection] = useState<string | null>(null);
  const shown = section ? tables.filter((t) => t.section === section) : tables;

  if (tables.length === 0) {
    return (
      <p className="rounded-[10px] border border-dashed bg-card p-10 text-center text-sm text-muted-foreground">
        Bu şubede masa yok. Yöneticiniz panelden masa ekleyebilir.
      </p>
    );
  }

  const count = (k: StateKey) => tables.filter((t) => (t.check?.status ?? "empty") === k).length;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        {sections.length > 1 && (
          <div className="flex flex-wrap gap-1 rounded-[9px] bg-[#e9ebef] p-1" role="group" aria-label="Bölüm">
            {[null, ...sections].map((s) => (
              <button
                key={s ?? "_all"}
                type="button"
                onClick={() => setSection(s)}
                aria-pressed={section === s}
                className={cn(
                  "min-h-9 rounded-[6px] px-3.5 text-[13px] font-semibold transition-colors",
                  section === s ? "bg-card text-foreground shadow-[0_1px_2px_rgba(20,22,27,.08)]" : "text-[#6f7782] hover:text-foreground",
                )}
              >
                {s ?? "Tümü"}
              </button>
            ))}
          </div>
        )}
        <ul className="ml-auto flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground" aria-label="Özet">
          {(["empty", "OPEN", "BILL_REQUESTED"] as const).map((k) => (
            <li key={k} className="flex items-center gap-1.5">
              <span className={cn("size-2 rounded-full", STATE[k].dot)} aria-hidden />
              {STATE[k].label}
              <strong className="font-semibold text-foreground tabular-nums">{count(k)}</strong>
            </li>
          ))}
        </ul>
      </div>

      <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
        {shown.map((t) => {
          const key: StateKey = t.check?.status ?? "empty";
          const s = STATE[key];
          const qr = qrPending.includes(t.id);
          return (
            <li key={t.id}>
              <Link
                href={`/sube/${branchId}/garson/masa/${t.id}`}
                className={cn(
                  "flex min-h-[116px] flex-col justify-between gap-1.5 rounded-[12px] border p-3.5 transition-[transform,border-color] active:scale-[0.98]",
                  s.card,
                  qr && "ring-2 ring-[#e6a33a] ring-offset-1",
                )}
                aria-label={`Masa ${t.name}, ${s.label}${qr ? ", QR siparişi onay bekliyor" : ""}${t.check ? `, ${formatKurus(t.check.totalKurus)}` : ""}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <span className="block font-heading text-[26px] leading-none font-bold tracking-[-0.03em]">{t.name}</span>
                    <span className="mt-1 block truncate text-[11px] text-muted-foreground">{t.section}</span>
                  </div>
                  <span className={cn("rounded-[5px] px-1.5 py-0.5 text-[10px] font-semibold whitespace-nowrap", s.tag)}>{s.label}</span>
                </div>
                {t.check ? (
                  <div className="flex items-end justify-between gap-2">
                    <span className="flex items-center gap-1 text-[11px] text-muted-foreground">
                      <Clock className="size-3" aria-hidden />
                      <Elapsed since={t.check.openedAt} />
                    </span>
                    <span className="font-heading text-[17px] font-bold tabular-nums">{formatKurus(t.check.totalKurus)}</span>
                  </div>
                ) : qr ? null : (
                  <span className="text-[11px] text-[#9aa1ab]">Yeni sipariş</span>
                )}
                {qr && (
                  <span className="flex items-center gap-1 text-[11px] font-semibold text-[#a1600e]">
                    <BellRing className="size-3" aria-hidden />
                    QR siparişi bekliyor
                  </span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
