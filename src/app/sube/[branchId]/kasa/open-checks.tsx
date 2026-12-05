"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Bell, BellOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { playChime, unlockAudio } from "@/components/branch/alert-sound";
import { Elapsed } from "@/components/branch/elapsed";
import { useLiveEvent } from "@/components/branch/live-events";
import { formatKurus } from "@/lib/money";
import { cn } from "@/lib/utils";

interface OpenCheck {
  id: string;
  status: "OPEN" | "BILL_REQUESTED";
  openedAt: Date;
  lastOrderAt: Date;
  orderCount: number;
  totalKurus: number;
  paidKurus: number;
  table: { id: string; name: string; section: string };
}

const SOUND_KEY = "menuce:kasa-ses";

export function OpenChecks({ branchId, checks, tabs }: { branchId: string; checks: OpenCheck[]; tabs: React.ReactNode }) {
  const [flash, setFlash] = useState<Record<string, number>>({});
  const [sound, setSound] = useState(false);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- tarayıcı tercihini yükle
    setSound(localStorage.getItem(SOUND_KEY) !== "0");
    const unlock = () => unlockAudio();
    window.addEventListener("pointerdown", unlock, { once: true });
    return () => window.removeEventListener("pointerdown", unlock);
  }, []);

  useLiveEvent((e) => {
    if (!e.c || (e.t !== "order.created" && e.t !== "check.bill_requested")) return;
    setFlash((f) => ({ ...f, [e.c!]: Date.now() }));
    if (sound) playChime();
  });

  // Vurgu 10 sn sonra söner
  useEffect(() => {
    const ids = Object.keys(flash);
    if (ids.length === 0) return;
    const t = setTimeout(() => {
      const now = Date.now();
      setFlash((f) => Object.fromEntries(Object.entries(f).filter(([, at]) => now - at < 10_000)));
    }, 10_000);
    return () => clearTimeout(t);
  }, [flash]);

  function toggleSound() {
    unlockAudio();
    const next = !sound;
    setSound(next);
    localStorage.setItem(SOUND_KEY, next ? "1" : "0");
    if (next) setTimeout(playChime, 50);
  }

  const waiting = checks.filter((c) => c.status === "BILL_REQUESTED").length;
  const openTotal = checks.reduce((t, c) => t + c.totalKurus - c.paidKurus, 0);
  // Hesap isteyen masalar önce
  const sorted = [...checks].sort((a, b) => Number(b.status === "BILL_REQUESTED") - Number(a.status === "BILL_REQUESTED"));

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {tabs}
        <Button variant="outline" size="lg" onClick={toggleSound} aria-pressed={sound}>
          {sound ? <Bell /> : <BellOff />}
          {sound ? "Sesli uyarı açık" : "Sesli uyarı kapalı"}
        </Button>
      </div>

      <div className="grid grid-cols-3 gap-2.5">
        <Tile label="Açık hesap" value={checks.length} />
        <Tile label="Hesap bekleyen" value={waiting} tone={waiting ? "warn" : undefined} />
        <Tile label="Tahsil edilecek" value={formatKurus(openTotal)} />
      </div>

      {checks.length === 0 ? (
        <p className="rounded-[10px] border border-dashed bg-card p-10 text-center text-sm text-muted-foreground">
          Açık hesap yok. Garson sipariş gönderince burada belirir.
        </p>
      ) : (
        <ul className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {sorted.map((c) => {
            const flashing = flash[c.id] !== undefined;
            const requested = c.status === "BILL_REQUESTED";
            return (
              <li key={c.id}>
                <Link
                  href={`/sube/${branchId}/kasa/hesap/${c.id}`}
                  className={cn(
                    "flex h-full flex-col gap-4 rounded-[12px] border bg-card p-4 transition-[border-color,box-shadow] hover:border-[#c9c5f6]",
                    requested && "border-[#f2c879] bg-[#fff7e8] hover:border-[#e6a33a]",
                    flashing && "border-iris shadow-[0_0_0_4px_rgba(124,116,238,.22)]",
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span className="font-mono text-[9px] tracking-[0.08em] text-[#959ca6]">MASA</span>
                      <div className="font-heading text-[26px] leading-none font-bold tracking-[-0.03em]">{c.table.name}</div>
                      <div className="mt-1 text-[11px] text-muted-foreground">{c.table.section}</div>
                    </div>
                    {requested ? (
                      <span className="rounded-[5px] bg-[#e6a33a] px-2 py-1 text-[11px] font-semibold text-white">Hesap istendi</span>
                    ) : flashing ? (
                      <span className="animate-pulse rounded-[5px] bg-iris px-2 py-1 text-[11px] font-semibold text-white">Yeni sipariş</span>
                    ) : null}
                  </div>
                  <div className="mt-auto flex items-end justify-between gap-2 border-t border-dashed border-[#e4e6eb] pt-3">
                    <div className="text-[11px] text-muted-foreground">
                      {c.orderCount} gönderim
                      <br />
                      son <Elapsed since={c.lastOrderAt} />
                    </div>
                    <div className="text-right">
                      <div className="font-heading text-xl font-bold tabular-nums">{formatKurus(c.totalKurus)}</div>
                      {c.paidKurus > 0 && (
                        <div className="text-[11px] text-muted-foreground tabular-nums">Ödenen {formatKurus(c.paidKurus)}</div>
                      )}
                    </div>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function Tile({ label, value, tone }: { label: string; value: React.ReactNode; tone?: "warn" }) {
  return (
    <div className={cn("rounded-[10px] border bg-card px-3.5 py-3", tone === "warn" && "border-[#f2c879] bg-[#fff7e8]")}>
      <span className="block text-[11px] text-muted-foreground">{label}</span>
      <strong className="mt-1 block font-heading text-xl leading-tight font-bold tracking-[-0.02em] tabular-nums sm:text-2xl">{value}</strong>
    </div>
  );
}
