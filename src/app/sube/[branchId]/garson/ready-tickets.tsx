"use client";

import { Check, ChefHat } from "lucide-react";
import { Button } from "@/components/ui/button";
import { playChime } from "@/components/branch/alert-sound";
import { Elapsed } from "@/components/branch/elapsed";
import { useLiveEvent } from "@/components/branch/live-events";
import { useServerAction } from "@/hooks/use-server-action";
import { setKitchenStatusAction } from "@/features/kitchen/actions";
import type { KitchenTicket } from "@/server/services/kitchen";

/** Mutfağın "hazır" dediği fişler: garson masaya götürüp "Servis edildi" der. Hazır olunca ses çalar. */
export function ReadyTickets({ tickets }: { tickets: KitchenTicket[] }) {
  useLiveEvent((e) => {
    if (e.t === "order.status" && e.s === "READY") playChime();
  });
  if (tickets.length === 0) return null;
  return (
    <section aria-labelledby="ready-tickets" className="mb-5 rounded-[12px] border border-[#9fd8b5] bg-[#f1fbf5] p-3 sm:p-4">
      <h2 id="ready-tickets" className="mb-3 flex items-center gap-2 font-heading text-[17px] font-bold">
        <ChefHat className="size-5 text-[#1f7a46]" aria-hidden />
        Mutfakta hazır, masaya götürün
        <span className="rounded-full bg-[#1f9254] px-2 py-0.5 text-[12px] text-white tabular-nums">{tickets.length}</span>
      </h2>
      <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {tickets.map((t) => (
          <ReadyCard key={t.id} ticket={t} />
        ))}
      </ul>
    </section>
  );
}

function ReadyCard({ ticket: t }: { ticket: KitchenTicket }) {
  const { pending, run } = useServerAction();
  const lines = t.items.filter((i) => i.quantity > i.voided);
  return (
    <li className="flex items-center gap-3 rounded-[10px] border bg-card p-2.5">
      <span className="grid h-11 min-w-11 place-items-center rounded-[9px] bg-[#1d1d1f] px-2 font-heading text-[17px] font-bold text-white">
        {t.table.name}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[14px] font-medium">{lines.map((i) => `${i.quantity - i.voided}× ${i.name}`).join(", ")}</p>
        <p className="text-[12px] text-muted-foreground">
          Hazır · {t.readyAt ? <Elapsed since={t.readyAt} /> : null}
        </p>
      </div>
      <Button
        size="lg"
        disabled={pending}
        onClick={() =>
          run(() => setKitchenStatusAction({ orderId: t.id, from: "READY", to: "SERVED" }), { success: `Masa ${t.table.name} servis edildi` })
        }
      >
        <Check />
        Servis edildi
      </Button>
    </li>
  );
}
