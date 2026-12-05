import { AdminShell, type AdminNavGroup } from "@/components/app/admin-shell";
import { requireRestaurantAdmin } from "@/server/auth/session";
import { getRestaurantSettings } from "@/server/services/restaurant";

const NAV: AdminNavGroup[] = [
  { label: "GENEL", items: [{ href: "/panel", label: "Genel bakış", icon: "dashboard", exact: true }] },
  {
    label: "İŞLETME",
    items: [
      { href: "/panel/menuler", label: "Menüler", icon: "menu" },
      { href: "/panel/gorunum", label: "QR menü görünümü", icon: "palette" },
      { href: "/panel/subeler", label: "Şubeler ve masalar", icon: "branch" },
      { href: "/panel/personel", label: "Personel", icon: "staff" },
    ],
  },
  {
    label: "ANALİZ",
    items: [
      { href: "/panel/raporlar", label: "Raporlar", icon: "chart" },
      { href: "/panel/denetim", label: "Denetim kaydı", icon: "audit" },
    ],
  },
  { label: "SİSTEM", items: [{ href: "/panel/ayarlar", label: "Restoran ayarları", icon: "settings" }] },
];

export default async function PanelLayout({ children }: LayoutProps<"/panel">) {
  const ctx = await requireRestaurantAdmin();
  const restaurant = await getRestaurantSettings(ctx);
  return (
    <AdminShell
      product="YÖNETİM"
      title={ctx.restaurantName}
      groups={NAV}
      user={{ name: ctx.name, email: ctx.email }}
      externalLink={{ href: `/m/${restaurant.slug}`, label: "QR menüyü aç" }}
    >
      {children}
    </AdminShell>
  );
}
