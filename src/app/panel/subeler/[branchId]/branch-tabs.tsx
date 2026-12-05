"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutGrid, PackageX, Settings2 } from "lucide-react";
import { cn } from "@/lib/utils";

export function BranchTabs({ branchId }: { branchId: string }) {
  const pathname = usePathname();
  const base = `/panel/subeler/${branchId}`;
  const tabs = [
    { href: base, label: "Genel", icon: Settings2 },
    { href: `${base}/masalar`, label: "Masalar", icon: LayoutGrid },
    { href: `${base}/stok`, label: "Stok durumu", icon: PackageX },
  ];
  return (
    <nav className="flex gap-5 border-b border-border" aria-label="Şube bölümleri">
      {tabs.map((t) => {
        const active = pathname === t.href;
        return (
          <Link
            key={t.href}
            href={t.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "-mb-px flex items-center gap-1.5 border-b-2 pt-1 pb-2.5 text-[13px] font-semibold transition-colors",
              active ? "border-iris text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            <t.icon className={cn("size-4", active ? "text-iris" : "text-[#9aa1ab]")} aria-hidden />
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}
