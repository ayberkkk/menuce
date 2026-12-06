"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { cn } from "@/lib/utils";

export interface LiveEvent {
  t: string;
  c?: string;
  m?: string;
  /** order.status olayında siparişin yeni durumu */
  s?: string;
}

export const LIVE_EVENT = "menuce:olay";

/**
 * Şube olaylarını (SSE) dinler: her olayda sayfayı sunucudan yeniler ve olayı pencereye
 * `menuce:olay` olarak yayar (kasa ekranı vurgu/ses için kullanır).
 * Bağlantı koparsa tarayıcı kendisi yeniden bağlanır; yeniden bağlanınca tam yenileme yapılır.
 */
export function LiveEvents({ branchId, tone = "light" }: { branchId: string; tone?: "light" | "dark" }) {
  const router = useRouter();
  const [state, setState] = useState<"connecting" | "live" | "offline">("connecting");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let first = true;
    const source = new EventSource(`/api/sube/${branchId}/olaylar`);
    const refresh = () => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => router.refresh(), 150);
    };
    source.onopen = () => setState("live");
    source.onerror = () => setState(source.readyState === EventSource.CLOSED ? "offline" : "connecting");
    source.onmessage = (msg) => {
      let event: LiveEvent;
      try {
        event = JSON.parse(msg.data) as LiveEvent;
      } catch {
        return;
      }
      if (event.t === "ready") {
        setState("live");
        // İlk bağlantıda sayfa zaten taze; yeniden bağlantıda kaçan olaylar için yenile
        if (!first) refresh();
        first = false;
        return;
      }
      refresh();
      window.dispatchEvent(new CustomEvent<LiveEvent>(LIVE_EVENT, { detail: event }));
    };
    // Sekme arka plandan dönünce de güncel olsun
    const onVisible = () => document.visibilityState === "visible" && refresh();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      source.close();
      document.removeEventListener("visibilitychange", onVisible);
      if (timer.current) clearTimeout(timer.current);
    };
  }, [branchId, router]);

  const label = { connecting: "Bağlanıyor…", live: "Canlı", offline: "Bağlantı yok" }[state];
  return (
    <span
      className={cn(
        "flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium",
        tone === "dark" ? "bg-[#1f222a] text-[#aab0bb]" : "bg-card text-muted-foreground",
        state === "offline" && (tone === "dark" ? "bg-[#3a1f1f] text-[#ffb4ae]" : "bg-[#fff0ef] text-[#bd5149]"),
      )}
      role="status"
      aria-live="polite"
    >
      <span
        aria-hidden
        className={cn(
          "size-2 rounded-full",
          state === "live" && "bg-emerald-400 shadow-[0_0_0_3px_rgba(52,211,153,.18)]",
          state === "connecting" && "animate-pulse bg-amber-400",
          state === "offline" && "bg-red-500",
        )}
      />
      <span className={cn(state === "live" && "hidden sm:inline")}>{label}</span>
    </span>
  );
}

/** Kasa/garson ekranında olayları dinlemek için. */
export function useLiveEvent(handler: (e: LiveEvent) => void) {
  const ref = useRef(handler);
  useEffect(() => {
    ref.current = handler;
  });
  useEffect(() => {
    const fn = (e: Event) => ref.current((e as CustomEvent<LiveEvent>).detail);
    window.addEventListener(LIVE_EVENT, fn);
    return () => window.removeEventListener(LIVE_EVENT, fn);
  }, []);
}
