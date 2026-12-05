"use client";

import { useOptimistic, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { StatusBadge } from "@/components/app/page-header";
import { formatKurus } from "@/lib/money";
import { cn } from "@/lib/utils";
import { setItemAvailabilityAction } from "@/features/branch/actions";

type Availability = "SOLD_OUT" | "HIDDEN" | null;

interface Category {
  id: string;
  name: string;
  items: { id: string; name: string; priceKurus: number; isVisible: boolean; availability: Availability }[];
}

const OPTIONS: { value: Availability; label: string }[] = [
  { value: null, label: "Satışta" },
  { value: "SOLD_OUT", label: "Tükendi" },
  { value: "HIDDEN", label: "Gizli" },
];

/** Şube bazında ürün durumu (yönetici ve garson ekranlarında ortak). */
export function AvailabilityList({
  branchId,
  categories,
  canHide,
}: {
  branchId: string;
  categories: Category[];
  canHide: boolean;
}) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [state, setOptimistic] = useOptimistic(
    categories,
    (current: Category[], change: { itemId: string; value: Availability }) =>
      current.map((c) => ({
        ...c,
        items: c.items.map((i) => (i.id === change.itemId ? { ...i, availability: change.value } : i)),
      })),
  );

  function set(itemId: string, value: Availability) {
    startTransition(async () => {
      setOptimistic({ itemId, value });
      const res = await setItemAvailabilityAction(branchId, itemId, value);
      if (!res.ok) {
        toast.error(res.error);
        router.refresh();
      }
    });
  }

  const options = canHide ? OPTIONS : OPTIONS.filter((o) => o.value !== "HIDDEN");

  return (
    <div className="flex flex-col gap-6">
      {state.map((c) => (
        <section key={c.id}>
          <h2 className="mb-2 flex items-baseline gap-2 font-heading text-sm font-bold">
            {c.name}
            <span className="font-mono text-[10px] font-medium text-[#9aa1ab]">{c.items.length}</span>
          </h2>
          <div className="divide-y divide-[#f1f2f5] overflow-hidden rounded-[10px] border bg-card">
            {c.items.map((item) => {
              const lockedHidden = !canHide && item.availability === "HIDDEN";
              return (
                <div key={item.id} className="flex flex-wrap items-center gap-3 px-4 py-2.5">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className={cn("text-[13px] font-semibold", item.availability && "text-muted-foreground line-through decoration-[#c0c4ca]")}>
                        {item.name}
                      </span>
                      {!item.isVisible && <StatusBadge>Menüde gizli</StatusBadge>}
                    </div>
                    <span className="text-xs text-muted-foreground tabular-nums">{formatKurus(item.priceKurus)}</span>
                  </div>
                  {lockedHidden ? (
                    <StatusBadge>Yönetici gizledi</StatusBadge>
                  ) : (
                    <div className="flex rounded-[8px] bg-[#f1f2f5] p-[3px]" role="radiogroup" aria-label={`${item.name} durumu`}>
                      {options.map((o) => (
                        <button
                          key={o.label}
                          type="button"
                          role="radio"
                          aria-checked={item.availability === o.value}
                          onClick={() => item.availability !== o.value && set(item.id, o.value)}
                          className={cn(
                            "min-h-9 rounded-[6px] px-3 text-xs font-semibold transition-colors",
                            item.availability === o.value
                              ? o.value === null
                                ? "bg-card text-[#28835e] shadow-[0_1px_2px_rgba(20,22,27,.1)]"
                                : o.value === "SOLD_OUT"
                                  ? "bg-[#e6a33a] text-white"
                                  : "bg-[#454c57] text-white"
                              : "text-[#6f7782] hover:text-foreground",
                          )}
                        >
                          {o.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
            {c.items.length === 0 && <p className="px-4 py-3 text-xs text-muted-foreground">Bu kategoride ürün yok.</p>}
          </div>
        </section>
      ))}
    </div>
  );
}
