"use client";

import { Copy, Download, ExternalLink, FileText } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export function QrCard({
  branchId,
  publicUrl,
  tableCount,
  isActive,
}: {
  branchId: string;
  publicUrl: string;
  tableCount: number;
  isActive: boolean;
}) {
  const base = `/api/panel/subeler/${branchId}/qr`;
  // Adres değişince önizleme yenilensin
  const version = encodeURIComponent(publicUrl);

  async function copy() {
    try {
      await navigator.clipboard.writeText(publicUrl);
      toast.success("Bağlantı kopyalandı");
    } catch {
      toast.error("Kopyalanamadı; bağlantıyı elle seçip kopyalayın");
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>QR menü</CardTitle>
        <CardDescription>
          Müşteriler bu kodu okutunca şubenin güncel menüsünü görür. Menü veya stok değişince QR kodu yeniden basmanız
          gerekmez.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4 sm:flex-row sm:items-start">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={`${base}?indir=0&v=${version}`}
          alt="Şubenin QR kodu"
          width={160}
          height={160}
          className="size-40 shrink-0 self-center rounded-lg border bg-white sm:self-start"
        />
        <div className="flex min-w-0 flex-1 flex-col gap-3">
          {!isActive && (
            <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
              Şube pasif olduğu için QR menü şu anda müşterilere gösterilmiyor.
            </p>
          )}
          <div className="flex items-center gap-2 rounded-lg border bg-muted/40 p-2 pl-3">
            <span className="min-w-0 flex-1 truncate font-mono text-sm" title={publicUrl}>
              {publicUrl}
            </span>
            <Button variant="ghost" size="icon-lg" aria-label="Bağlantıyı kopyala" onClick={copy}>
              <Copy />
            </Button>
            <Button
              variant="ghost"
              size="icon-lg"
              aria-label="Menüyü yeni sekmede aç"
              nativeButton={false}
              render={<a href={publicUrl} target="_blank" rel="noopener noreferrer" />}
            >
              <ExternalLink />
            </Button>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="lg" nativeButton={false} render={<a href={`${base}?bicim=png`} download />}>
              <Download />
              QR kodu indir (PNG)
            </Button>
            <Button variant="outline" size="lg" nativeButton={false} render={<a href={`${base}?bicim=pdf`} download />}>
              <FileText />
              Masa kartları (PDF)
            </Button>
          </div>
          <p className="text-sm text-muted-foreground">
            {tableCount > 0
              ? `PDF'te ${tableCount} aktif masanın her biri için, masa adı yazılı bir kart vardır (A4'e 4 kart).`
              : "Şubede aktif masa yok; PDF'te masa adı olmadan 4 kart basılır."}
          </p>
        </div>
      </CardContent>
    </Card>
  );
}
