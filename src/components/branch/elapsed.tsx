"use client";

import { useEffect, useState } from "react";

const clock = new Intl.DateTimeFormat("tr-TR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Istanbul" });

/** "35 dk" / "1 sa 10 dk". İlk render saat gösterir (sunucu/istemci aynı), sonra canlı süreye geçer. */
export function Elapsed({ since, className }: { since: Date; className?: string }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const id = setInterval(tick, 30_000);
    return () => clearInterval(id);
  }, []);
  const time = new Date(since);
  if (now === null) return <span className={className}>{clock.format(time)}</span>;
  const minutes = Math.max(0, Math.floor((now - time.getTime()) / 60_000));
  const text = minutes < 1 ? "şimdi" : minutes < 60 ? `${minutes} dk` : `${Math.floor(minutes / 60)} sa ${minutes % 60} dk`;
  return (
    <time dateTime={time.toISOString()} title={clock.format(time)} className={className}>
      {text}
    </time>
  );
}

export function ClockTime({ at, className }: { at: Date; className?: string }) {
  return (
    <time dateTime={new Date(at).toISOString()} className={className}>
      {clock.format(new Date(at))}
    </time>
  );
}
