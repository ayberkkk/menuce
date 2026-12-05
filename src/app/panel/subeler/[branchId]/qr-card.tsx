"use client";

import { Copy, Download, ExternalLink, FileText } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Panel } from "@/components/app/page-header";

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
    <Panel
      title="QR menü"
      description="Menü veya stok değişince QR kodu yeniden basmanız gerekmez."
      bodyClassName="flex flex-col gap-4 p-[18px] sm:flex-row sm:items-start"
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={`${base}?indir=0&v=${version}`}
        alt="Şubenin QR kodu"
        width={148}
        height={148}
        className="size-[148px] shrink-0 self-center rounded-[10px] border bg-white p-1.5 sm:self-start"
      />
      <div className="flex min-w-0 flex-1 flex-col gap-3">
        {!isActive && (
          <p className="rounded-[7px] bg-[#fff4df] px-3 py-2 text-xs text-[#8a5a12]">
            Şube pasif olduğu için QR menü şu anda müşterilere gösterilmiyor.
          </p>
        )}
        <div className="flex items-center gap-1 rounded-[7px] border bg-[#fafbfc] py-1 pr-1 pl-3">
          <span className="min-w-0 flex-1 truncate font-mono text-xs text-[#454c57]" title={publicUrl}>
            {publicUrl.replace(/^https?:\/\//, "")}
          </span>
          <Button variant="ghost" size="icon" aria-label="Bağlantıyı kopyala" onClick={copy}>
            <Copy />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Menüyü yeni sekmede aç"
            nativeButton={false}
            render={<a href={publicUrl} target="_blank" rel="noopener noreferrer" />}
          >
            <ExternalLink />
          </Button>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button nativeButton={false} render={<a href={`${base}?bicim=png`} download />}>
            <Download />
            QR kodu (PNG)
          </Button>
          <Button variant="outline" nativeButton={false} render={<a href={`${base}?bicim=pdf`} download />}>
            <FileText />
            Masa kartları (PDF)
          </Button>
        </div>
        <p className="text-[11px] leading-relaxed text-muted-foreground">
          {tableCount > 0
            ? `PDF'te ${tableCount} aktif masanın her biri için masa adı yazılı bir kart var (A4'e 4 kart).`
            : "Şubede aktif masa yok; PDF'te masa adı olmadan 4 kart basılır."}
        </p>
      </div>
    </Panel>
  );
}
