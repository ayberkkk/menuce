import { Segmented } from "@/components/branch/branch-shell";

export function CashierTabs({
  branchId,
  active,
  openCount,
  closedCount,
}: {
  branchId: string;
  active: "open" | "closed";
  openCount?: number;
  closedCount?: number;
}) {
  return (
    <Segmented
      items={[
        { href: `/sube/${branchId}/kasa`, label: "Açık hesaplar", count: openCount, active: active === "open" },
        { href: `/sube/${branchId}/kasa/kapanan`, label: "Bugün kapananlar", count: closedCount, active: active === "closed" },
      ]}
    />
  );
}
