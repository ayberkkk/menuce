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
    <header className="sticky top-0 z-20 flex items-center justify-between gap-4 border-b bg-background px-4 py-3">
      <div className="flex min-w-0 items-center gap-3">
        {leading}
        <Link href="/" className="text-lg font-semibold tracking-tight">
          Menü<span className="text-primary">ce</span>
        </Link>
        <div className="hidden min-w-0 truncate sm:block">
          <span className="font-medium">{title}</span>
          {subtitle && <span className="text-muted-foreground"> · {subtitle}</span>}
        </div>
      </div>
      <div className="flex items-center gap-3">
        <span className="hidden text-sm text-muted-foreground sm:inline">{userName}</span>
        <form action={logoutAction}>
          <Button type="submit" variant="outline" size="lg">
            <LogOut />
            Çıkış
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
