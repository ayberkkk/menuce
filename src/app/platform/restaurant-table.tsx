import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { MonoLabel, StatusBadge } from "@/components/app/page-header";
import {
  SUBSCRIPTION_STATUS_LABEL,
  billingEnabled,
  formatSubscriptionDate,
  subscriptionState,
} from "@/lib/subscription";

const dateFmt = new Intl.DateTimeFormat("tr-TR", {
  dateStyle: "medium",
  timeZone: "Europe/Istanbul",
});

export interface RestaurantRow {
  id: string;
  name: string;
  slug: string;
  isActive: boolean;
  createdAt: Date;
  trialEndsAt: Date;
  paidUntil: Date | null;
  _count: { branches: number; users: number };
}

const numFmt = new Intl.NumberFormat("tr-TR");

export function RestaurantTable({
  restaurants,
  usage,
}: {
  restaurants: RestaurantRow[];
  /** Son 30 günde menü ziyareti ve yapay zekâ isteği (restoran kimliğine göre) */
  usage?: Map<string, { visits30: number; ai30: number }>;
}) {
  if (restaurants.length === 0) {
    return (
      <p className="px-[18px] py-10 text-center text-xs text-muted-foreground">
        Henüz restoran yok.
      </p>
    );
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-xs">
        <thead>
          <tr className="border-b border-[#eef0f3] bg-[#fafbfc] text-left">
            <th className="px-[18px] py-2.5">
              <MonoLabel>RESTORAN</MonoLabel>
            </th>
            <th className="px-[18px] py-2.5 text-right">
              <MonoLabel>ŞUBE</MonoLabel>
            </th>
            <th className="px-[18px] py-2.5 text-right">
              <MonoLabel>KULLANICI</MonoLabel>
            </th>
            {usage && (
              <>
                <th className="px-[18px] py-2.5 text-right" title="Son 30 günde QR menü açılışı">
                  <MonoLabel>ZİYARET 30G</MonoLabel>
                </th>
                <th className="hidden px-[18px] py-2.5 text-right md:table-cell" title="Son 30 günde yapay zekâ isteği">
                  <MonoLabel>YZ 30G</MonoLabel>
                </th>
              </>
            )}
            <th className="hidden px-[18px] py-2.5 sm:table-cell">
              <MonoLabel>OLUŞTURULMA</MonoLabel>
            </th>
            <th className="px-[18px] py-2.5">
              <MonoLabel>ABONELİK</MonoLabel>
            </th>
            <th className="px-[18px] py-2.5">
              <MonoLabel>DURUM</MonoLabel>
            </th>
            <th className="w-8" />
          </tr>
        </thead>
        <tbody>
          {restaurants.map((r) => {
            const sub = subscriptionState(r);
            return (
              <tr
                key={r.id}
                className="group relative border-b border-[#f1f2f5] last:border-0 hover:bg-[#fafaff]"
              >
                <td className="px-[18px] py-3">
                  <Link
                    href={`/platform/restoranlar/${r.id}`}
                    className="block font-semibold after:absolute after:inset-0"
                  >
                    {r.name}
                  </Link>
                  <span className="font-mono text-[11px] text-[#8a919c]">
                    /m/{r.slug}
                  </span>
                </td>
                <td className="px-[18px] py-3 text-right tabular-nums">
                  {r._count.branches}
                </td>
                <td className="px-[18px] py-3 text-right tabular-nums">
                  {r._count.users}
                </td>
                {usage && (
                  <>
                    <td className="px-[18px] py-3 text-right tabular-nums">
                      {numFmt.format(usage.get(r.id)?.visits30 ?? 0)}
                    </td>
                    <td className="hidden px-[18px] py-3 text-right tabular-nums md:table-cell">
                      {numFmt.format(usage.get(r.id)?.ai30 ?? 0)}
                    </td>
                  </>
                )}
                <td className="hidden px-[18px] py-3 text-muted-foreground sm:table-cell">
                  {dateFmt.format(r.createdAt)}
                </td>
                <td className="px-[18px] py-3">
                  {!billingEnabled() ? (
                    <StatusBadge tone="ok">Ücretsiz</StatusBadge>
                  ) : (
                  <>
                  <StatusBadge
                    tone={
                      sub.status === "ACTIVE"
                        ? "ok"
                        : sub.status === "EXPIRED"
                          ? "bad"
                          : undefined
                    }
                  >
                    {SUBSCRIPTION_STATUS_LABEL[sub.status]}
                  </StatusBadge>
                  <span className="mt-0.5 block font-mono text-[10.5px] text-[#8a919c]">
                    {formatSubscriptionDate(sub.endsAt)}
                  </span>
                  </>
                  )}
                </td>
                <td className="px-[18px] py-3">
                  {r.isActive ? (
                    <StatusBadge tone="ok">Aktif</StatusBadge>
                  ) : (
                    <StatusBadge>Pasif</StatusBadge>
                  )}
                </td>
                <td className="pr-4 text-muted-foreground">
                  <ChevronRight
                    className="size-4 transition-transform group-hover:translate-x-0.5"
                    aria-hidden
                  />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
