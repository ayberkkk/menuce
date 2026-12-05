import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
      <h1 className="text-2xl font-semibold">Sayfa bulunamadı</h1>
      <Button size="lg" nativeButton={false} render={<Link href="/" />}>
        Ana sayfaya dön
      </Button>
    </main>
  );
}
