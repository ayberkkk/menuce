import { AppHeader } from "@/components/app/app-header";
import { requireSuperAdmin } from "@/server/auth/session";

export default async function PlatformLayout({ children }: LayoutProps<"/platform">) {
  const ctx = await requireSuperAdmin();
  return (
    <div className="flex min-h-svh flex-col">
      <AppHeader title="Platform yönetimi" userName={ctx.name} />
      <main className="flex-1 p-4 md:p-8">
        <div className="mx-auto max-w-5xl">{children}</div>
      </main>
    </div>
  );
}
