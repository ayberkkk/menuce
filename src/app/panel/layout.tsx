import { AppHeader } from "@/components/app/app-header";
import { MobileNav, SideNav, type NavItem } from "@/components/app/side-nav";
import { requireRestaurantAdmin } from "@/server/auth/session";

const NAV: NavItem[] = [
  { href: "/panel", label: "Genel bakış", exact: true },
  { href: "/panel/menuler", label: "Menüler" },
  { href: "/panel/subeler", label: "Şubeler ve masalar" },
  { href: "/panel/personel", label: "Personel" },
  { href: "/panel/ayarlar", label: "Restoran ayarları" },
];

export default async function PanelLayout({ children }: LayoutProps<"/panel">) {
  const ctx = await requireRestaurantAdmin();
  return (
    <div className="flex min-h-svh flex-col">
      <AppHeader
        title="Yönetim paneli"
        subtitle={ctx.restaurantName}
        userName={ctx.name}
        leading={<MobileNav items={NAV} title={ctx.restaurantName} />}
      />
      <div className="flex flex-1">
        <SideNav items={NAV} />
        <main className="min-w-0 flex-1 p-4 md:p-8">
          <div className="mx-auto max-w-5xl">{children}</div>
        </main>
      </div>
    </div>
  );
}
