import Link from "next/link";
import { formatKurus } from "@/lib/money";
import { MONTHLY_PRICE_KURUS } from "@/lib/subscription";

/** Panelin üstünde: deneme sürüyorsa kalan gün ve aylık plana geçiş bağlantısı. */
export function TrialBanner({ daysLeft }: { daysLeft: number }) {
  return (
    <div className="mb-5 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-[#ffd2bf] bg-iris-soft px-4 py-2.5 text-sm">
      <span className="font-semibold text-iris-foreground">
        Ücretsiz deneme · {daysLeft === 1 ? "son gün" : `${daysLeft} gün kaldı`}
      </span>
      <span className="text-muted-foreground">
        Sonrasında aylık {formatKurus(MONTHLY_PRICE_KURUS)}, şube sınırı yok.
      </span>
      <Link
        href="/abonelik"
        className="ml-auto font-semibold text-iris-foreground underline-offset-4 hover:underline"
      >
        Abonelik
      </Link>
    </div>
  );
}
