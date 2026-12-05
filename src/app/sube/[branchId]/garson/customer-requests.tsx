"use client";

import { useEffect, useState } from "react";
import { BellRing, Check, QrCode, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { playChime, unlockAudio } from "@/components/branch/alert-sound";
import { Elapsed } from "@/components/branch/elapsed";
import { useLiveEvent } from "@/components/branch/live-events";
import { useServerAction } from "@/hooks/use-server-action";
import { acceptCustomerOrderAction, rejectCustomerOrderAction } from "@/features/customer-orders/actions";
import { formatKurus } from "@/lib/money";
import type { PendingCustomerOrder } from "@/server/services/customer-orders";

const QUICK_REASONS = ["Ürün tükendi", "Mutfak kapandı", "Masada kimse yok", "Garson masaya geliyor"];

/**
 * Müşterinin masa QR'ından gönderdiği, onay bekleyen siparişler. Garson masaya bakıp onaylar
 * (sipariş kasaya geçer) ya da kısa bir açıklamayla reddeder (müşteri ekranında görünür).
 * Yeni istek gelince ses çalar (ilk dokunuştan sonra; tarayıcı kuralı).
 */
export function CustomerRequests({ requests, canAccept }: { requests: PendingCustomerOrder[]; canAccept: boolean }) {
  useEffect(() => {
    const unlock = () => unlockAudio();
    window.addEventListener("pointerdown", unlock, { once: true });
    return () => window.removeEventListener("pointerdown", unlock);
  }, []);
  useLiveEvent((e) => {
    if (e.t === "customer_order.created") playChime();
  });

  if (requests.length === 0) return null;
  return (
    <section aria-labelledby="qr-requests" className="mb-5 rounded-[12px] border border-[#f2c879] bg-[#fffaf0] p-3 sm:p-4">
      <h2 id="qr-requests" className="mb-3 flex items-center gap-2 font-heading text-[17px] font-bold">
        <BellRing className="size-5 text-[#c27c0e]" aria-hidden />
        QR siparişleri onay bekliyor
        <span className="rounded-full bg-[#e6a33a] px-2 py-0.5 text-[12px] text-white tabular-nums">{requests.length}</span>
      </h2>
      <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {requests.map((r) => (
          <RequestCard key={r.id} request={r} canAccept={canAccept} />
        ))}
      </ul>
    </section>
  );
}

function RequestCard({ request, canAccept }: { request: PendingCustomerOrder; canAccept: boolean }) {
  const { pending, run } = useServerAction();
  const [rejecting, setRejecting] = useState(false);
  const count = request.items.reduce((n, l) => n + l.quantity, 0);
  return (
    <li className="flex flex-col rounded-[10px] border bg-card">
      <div className="flex items-center justify-between gap-2 border-b px-3.5 py-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <span className="grid h-9 min-w-9 place-items-center rounded-[8px] bg-[#1d1d1f] px-2 font-heading text-[15px] font-bold text-white">
            {request.table.name}
          </span>
          <div className="min-w-0">
            <p className="truncate text-[13px] font-semibold">
              Masa {request.table.name} <span className="font-normal text-muted-foreground">· {request.table.section}</span>
            </p>
            <p className="flex items-center gap-1 text-[11px] text-muted-foreground">
              <QrCode className="size-3" aria-hidden />
              <Elapsed since={request.createdAt} /> önce
            </p>
          </div>
        </div>
        <span className="shrink-0 font-semibold tabular-nums">{formatKurus(request.totalKurus)}</span>
      </div>
      <ul className="flex-1 px-3.5 py-2.5 text-[14px]">
        {request.items.map((l, i) => (
          <li key={i} className="flex gap-2 py-0.5">
            <span className="w-7 shrink-0 font-bold tabular-nums">{l.quantity}×</span>
            <span className="min-w-0">
              {l.name}
              {l.note && <span className="block text-[12px] text-[#a1600e]">Not: {l.note}</span>}
            </span>
          </li>
        ))}
        {request.note && <li className="mt-2 rounded-[6px] bg-[#fff7e8] px-2 py-1.5 text-[13px]">“{request.note}”</li>}
      </ul>
      <div className="flex gap-2 border-t p-2.5">
        <Button variant="outline" size="lg" className="flex-1" disabled={pending} onClick={() => setRejecting(true)}>
          <X />
          Reddet
        </Button>
        {canAccept && (
          <Button
            size="lg"
            className="flex-[1.4]"
            disabled={pending}
            onClick={() =>
              run(() => acceptCustomerOrderAction(request.id), { success: `Masa ${request.table.name}: ${count} ürün kasaya gönderildi` })
            }
          >
            <Check />
            Onayla, kasaya gönder
          </Button>
        )}
      </div>
      {rejecting && (
        <RejectDialog
          tableName={request.table.name}
          pending={pending}
          onClose={() => setRejecting(false)}
          onConfirm={(reason) =>
            run(() => rejectCustomerOrderAction({ customerOrderId: request.id, reason }), {
              success: "Sipariş reddedildi",
              onSuccess: () => setRejecting(false),
            })
          }
        />
      )}
    </li>
  );
}

function RejectDialog({
  tableName,
  pending,
  onClose,
  onConfirm,
}: {
  tableName: string;
  pending: boolean;
  onClose: () => void;
  onConfirm: (reason: string) => void;
}) {
  const [reason, setReason] = useState("");
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Masa {tableName} siparişi reddedilsin mi?</DialogTitle>
          <DialogDescription>Açıklama müşterinin telefonunda görünür. Boş bırakabilirsiniz.</DialogDescription>
        </DialogHeader>
        <div className="flex flex-wrap gap-2">
          {QUICK_REASONS.map((r) => (
            <Button key={r} type="button" variant={reason === r ? "default" : "outline"} size="sm" onClick={() => setReason(r)}>
              {r}
            </Button>
          ))}
        </div>
        <Input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={140} placeholder="Açıklama (isteğe bağlı)" aria-label="Açıklama" />
        <DialogFooter>
          <Button variant="ghost" onClick={onClose} disabled={pending}>
            Vazgeç
          </Button>
          <Button variant="destructive" onClick={() => onConfirm(reason)} disabled={pending}>
            Reddet
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
