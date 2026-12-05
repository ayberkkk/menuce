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

  return (
    <div className="flex min-h-svh flex-col bg-muted/30">
      <header style={{ backgroundColor: r.primaryColor, color: readableTextColor(r.primaryColor) }}>
        <div className="mx-auto flex max-w-2xl items-center gap-4 px-4 py-6">
          {r.logoPath && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={`/api/uploads/${r.logoPath}`} alt="" width={64} height={64} className="size-16 rounded-xl bg-white object-contain p-1" />
          )}
          <div>
            <h1 className="text-2xl font-semibold">{r.name}</h1>
            <p className="opacity-85">Şube seçin</p>
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-2xl px-4 py-6">
        <ul className="divide-y rounded-xl border bg-card">
          {r.branches.map((b) => (
            <li key={b.slug}>
              <Link href={publicMenuPath(r.slug, b.slug)} className="flex items-center gap-3 p-4 hover:bg-muted/50">
                <span className="flex-1">
                  <span className="block font-medium">{b.name}</span>
                  {b.address && <span className="block text-sm text-muted-foreground">{b.address}</span>}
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
