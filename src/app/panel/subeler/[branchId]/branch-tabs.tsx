"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

export function BranchTabs({ branchId }: { branchId: string }) {
  const pathname = usePathname();
  const base = `/panel/subeler/${branchId}`;
  const tabs = [
    { href: base, label: "Genel" },
    { href: `${base}/masalar`, label: "Masalar" },
    { href: `${base}/stok`, label: "Stok durumu" },
  ];
  return (
    <nav className="flex gap-1 border-b" aria-label="Şube bölümleri">
      {tabs.map((t) => (
        <Link
          key={t.href}
          href={t.href}
          className={cn(
            "-mb-px border-b-2 px-4 py-2.5 text-sm font-medium",
            pathname === t.href ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
          )}
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );
}
