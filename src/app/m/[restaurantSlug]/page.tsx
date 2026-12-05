import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ChevronRight } from "lucide-react";
import { readableTextColor } from "@/lib/color";
import { loadPublicRestaurant } from "@/server/public/cache";
import { publicMenuPath } from "@/server/public/url";

type Props = PageProps<"/m/[restaurantSlug]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { restaurantSlug } = await params;
  const r = await loadPublicRestaurant(restaurantSlug);
  return r ? { title: { absolute: `${r.name} · Menü` } } : { title: "Menü bulunamadı" };
}

/** Restoran adresi: tek şube varsa doğrudan menüye, birden fazlaysa şube seçimine. */
export default async function RestaurantBranchesPage({ params }: Props) {
  const { restaurantSlug } = await params;
  const r = await loadPublicRestaurant(restaurantSlug);
  if (!r || r.branches.length === 0) notFound();
  if (r.branches.length === 1) redirect(publicMenuPath(r.slug, r.branches[0].slug));

  const fg = readableTextColor(r.primaryColor);
  return (
    <div className="flex min-h-svh flex-col bg-white text-[#1d2026]">
      <header style={{ backgroundColor: r.primaryColor, color: fg }}>
        <div className="mx-auto flex max-w-2xl items-center gap-4 px-5 pt-8 pb-10">
          {r.logoPath && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={`/api/uploads/${r.logoPath}`}
              alt=""
              width={72}
              height={72}
              className="size-[72px] rounded-2xl bg-white object-contain p-1.5 shadow-[0_6px_20px_rgba(0,0,0,.15)]"
            />
          )}
          <div>
            <h1 className="font-heading text-[28px] leading-[1.1] font-extrabold tracking-[-0.03em]">{r.name}</h1>
            <p className="mt-1.5 text-[14px] font-medium opacity-85">Menüyü görmek için şubenizi seçin</p>
          </div>
        </div>
      </header>
      <main className="relative -mt-5 w-full flex-1 rounded-t-[28px] bg-white">
        <ul className="mx-auto max-w-2xl divide-y divide-[#eceef1] pt-4">
          {r.branches.map((b) => (
            <li key={b.slug}>
              <Link href={publicMenuPath(r.slug, b.slug)} className="flex items-center gap-3 px-5 py-5 active:bg-[#f4f5f7]">
                <span className="flex-1">
                  <span className="block text-[17px] font-semibold">{b.name}</span>
                  {b.address && <span className="mt-0.5 block text-[14px] text-muted-foreground">{b.address}</span>}
                </span>
                <ChevronRight className="size-5 text-muted-foreground" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      </main>
    </div>
  );
}
