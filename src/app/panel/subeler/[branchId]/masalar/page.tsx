import type { Metadata } from "next";
import { requireRestaurantAdmin } from "@/server/auth/session";
import { listTables } from "@/server/services/tables";
import { TablesManager } from "./tables-manager";

export const metadata: Metadata = { title: "Masalar" };

export default async function TablesPage({ params }: PageProps<"/panel/subeler/[branchId]/masalar">) {
  const { branchId } = await params;
  const ctx = await requireRestaurantAdmin();
  // layout şubenin bu restorana ait olduğunu zaten doğruladı (değilse 404)
  const tables = await listTables(ctx, branchId);
  return (
    <TablesManager
      branchId={branchId}
      tables={tables.map((t) => ({
        id: t.id,
        name: t.name,
        section: t.section,
        isActive: t.isActive,
        hasOpenCheck: t._count.checks > 0,
      }))}
    />
  );
}
