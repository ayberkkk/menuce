import { MenuceLogo, MenuceMark } from "@/components/site/brand";
import Link from "next/link";
import { LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { logoutAction } from "@/app/giris/actions";

/** Oturum açmış ekranların üst çubuğu. */
export function AppHeader({
  title,
  subtitle,
  userName,
  leading,
}: {
  title: string;
  subtitle?: string | null;
  userName: string;
  leading?: React.ReactNode;
}) {
  return (
    <header className="sticky top-0 z-20 flex h-[58px] items-center justify-between gap-4 border-b bg-card px-4">
      <div className="flex min-w-0 items-center gap-3">
        {leading}
        <Link href="/" className="flex items-center gap-2.5" aria-label="Menüce">
          <span className="sm:hidden">
            <MenuceMark size={26} />
          </span>
          <MenuceLogo height={18} className="hidden sm:block" />
        </Link>
        <span className="h-5 w-px bg-border" aria-hidden />
        <div className="min-w-0 truncate text-sm">
          <span className="font-semibold">{title}</span>
          {subtitle && <span className="text-muted-foreground"> · {subtitle}</span>}
        </div>
      </div>
      <div className="flex items-center gap-3">
        <span className="hidden text-xs text-muted-foreground sm:inline">{userName}</span>
        <form action={logoutAction}>
          <Button type="submit" variant="outline">
            <LogOut />
            <span className="hidden sm:inline">Çıkış</span>
          </Button>
        </form>
      </div>
    </header>
  );
}

export function ComingSoon({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex flex-1 items-center justify-center p-6">
      <div className="max-w-md rounded-xl border border-dashed p-8 text-center text-muted-foreground">
        {children}
      </div>
    </main>
  );
}
