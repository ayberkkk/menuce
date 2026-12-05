import { AdminShell, type AdminNavGroup } from "@/components/app/admin-shell";
import { requireSuperAdmin } from "@/server/auth/session";

const NAV: AdminNavGroup[] = [
  { label: "GENEL", items: [{ href: "/platform", label: "Platform özeti", icon: "dashboard", exact: true }] },
  {
    label: "RESTORANLAR",
    items: [
      { href: "/platform/restoranlar", label: "Restoranlar", icon: "store" },
      { href: "/platform/restoranlar/yeni", label: "Restoran ekle", icon: "plus", exact: true },
    ],
  },
];

export default async function PlatformLayout({ children }: LayoutProps<"/platform">) {
  const ctx = await requireSuperAdmin();
  return (
    <AdminShell product="PLATFORM" groups={NAV} user={{ name: ctx.name, email: ctx.email }}>
      {children}
    </AdminShell>
  );
}
