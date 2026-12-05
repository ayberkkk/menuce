import type { Metadata } from "next";
import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { PageHeader } from "@/components/app/page-header";
import { Button } from "@/components/ui/button";
import { requireRestaurantAdmin } from "@/server/auth/session";
import { getAppearance } from "@/server/services/restaurant";
import { AppearanceEditor } from "./appearance-editor";

export const metadata: Metadata = { title: "QR menü görünümü" };

export default async function AppearancePage() {
  const ctx = await requireRestaurantAdmin();
  const data = await getAppearance(ctx);
  const branchSlug = data.preview?.branch.slug;

  return (
    <>
      <PageHeader
        title="QR menü görünümü"
        description="Logo, kapak, renkler, tema ve ürün düzeni bütün şubelerin QR menüsünde kullanılır. Sağdaki önizleme kaydetmeden önce değişiklikleri gösterir."
        actions={
          branchSlug && (
            <Button
              variant="outline"
              nativeButton={false}
              render={<Link href={`/m/${data.restaurant.slug}/${branchSlug}`} target="_blank" rel="noreferrer" />}
            >
              Canlı menüyü aç <ExternalLink className="size-3.5" aria-hidden />
            </Button>
          )
        }
      />
      <AppearanceEditor data={data} />
    </>
  );
}
