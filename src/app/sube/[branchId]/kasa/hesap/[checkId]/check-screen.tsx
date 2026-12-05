"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Ban, ChevronLeft, CreditCard, Banknote, Percent, Undo2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/app/field";
import { ClockTime } from "@/components/branch/elapsed";
import { useServerAction } from "@/hooks/use-server-action";
import { formatKurus, kurusToInput, parseLiraToKurus } from "@/lib/money";
import { cn } from "@/lib/utils";
import {
  addPaymentAction,
  applyDiscountAction,
  closeCheckAction,
  refundPaymentAction,
  removeDiscountAction,
  voidCheckAction,
  voidOrderItemAction,
} from "@/features/checks/actions";
import type { CheckDetail } from "@/server/services/checks";

type Item = CheckDetail["orders"][number]["items"][number];
type Payment = CheckDetail["payments"][number];

const STATUS = {
  OPEN: { label: "Açık", className: "bg-iris-soft text-iris-foreground" },
  BILL_REQUESTED: { label: "Hesap istendi", className: "bg-[#e6a33a] text-white" },
  CLOSED: { label: "Kapandı", className: "bg-[#e9f7f0] text-[#28835e]" },
  VOIDED: { label: "İptal edildi", className: "bg-[#f1f2f4] text-[#7a828d]" },
} as const;

const METHOD = { CASH: "Nakit", CARD: "Kart" } as const;

export function CheckScreen({ branchId, check, canVoid }: { branchId: string; check: CheckDetail; canVoid: boolean }) {
  const router = useRouter();
  const { pending, run } = useServerAction();
  const [voidItem, setVoidItem] = useState<Item | null>(null);
  const [refund, setRefund] = useState<Payment | null>(null);
  const [discountOpen, setDiscountOpen] = useState(false);
  const [voidCheckOpen, setVoidCheckOpen] = useState(false);

  const open = check.status === "OPEN" || check.status === "BILL_REQUESTED";
  const canClose = open && check.subtotalKurus > 0 && check.remainingKurus === 0;

  return (
    <main className="grid w-full flex-1 items-start gap-4 px-3 pt-4 pb-12 sm:px-5 lg:grid-cols-[minmax(0,1fr)_420px]">
      <section className="flex min-w-0 flex-col gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="outline" size="icon-lg" aria-label="Kasaya dön" nativeButton={false} render={<Link href={`/sube/${branchId}/kasa`} />}>
            <ChevronLeft />
          </Button>
          <div className="min-w-0">
            <span className="block font-mono text-[9px] tracking-[0.08em] text-[#959ca6]">{check.table.section.toLocaleUpperCase("tr")}</span>
            <h1 className="font-heading text-[24px] leading-none font-bold tracking-[-0.03em]">Masa {check.table.name}</h1>
          </div>
          <span className={cn("rounded-[5px] px-2 py-1 text-[11px] font-semibold", STATUS[check.status].className)}>
            {STATUS[check.status].label}
          </span>
          <span className="ml-auto font-mono text-[11px] text-muted-foreground">
            Açılış <ClockTime at={check.openedAt} />
            {check.closedAt && (
              <>
                {" "}
                · Kapanış <ClockTime at={check.closedAt} />
              </>
            )}
          </span>
        </div>

        <div className="overflow-hidden rounded-[12px] border bg-card">
          <h2 className="border-b border-[#eef0f3] px-4 py-3 font-heading text-sm font-bold">Siparişler</h2>
          {check.orders.length === 0 && <p className="px-4 py-6 text-center text-[13px] text-muted-foreground">Bu hesapta sipariş yok.</p>}
          <ol className="divide-y divide-[#f1f2f5]">
            {check.orders.map((o, index) => (
              <li key={o.id} className="px-4 py-3">
                <div className="mb-1.5 font-mono text-[10px] text-[#9aa1ab]">
                  {index + 1}. gönderim · <ClockTime at={o.createdAt} />
                  {o.createdBy && ` · ${o.createdBy}`}
                </div>
                <ul className="flex flex-col">
                  {o.items.map((i) => {
                    const active = i.quantity - i.voidedQuantity;
                    return (
                      <li key={i.id} className="flex min-h-11 items-center gap-3 text-[13px]">
                        <span className={cn("w-10 text-right font-semibold tabular-nums", active === 0 && "text-muted-foreground line-through")}>
                          {active === 0 ? i.quantity : active}×
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className={cn(active === 0 && "text-muted-foreground line-through")}>{i.name}</span>
                          {i.note && <span className="text-sm text-muted-foreground"> · {i.note}</span>}
                          {i.voidedQuantity > 0 && (
                            <span className="block text-[11px] text-[#bd5149]">
                              {i.voidedQuantity} adet iptal{i.voidReason ? `: ${i.voidReason}` : ""}
                            </span>
                          )}
                        </span>
                        <span className="tabular-nums">{formatKurus(active * i.unitPriceKurus)}</span>
                        {open && canVoid && active > 0 && (
                          <Button variant="ghost" size="icon-lg" aria-label={`${i.name} iptal`} onClick={() => setVoidItem(i)}>
                            <X />
                          </Button>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </li>
            ))}
          </ol>
        </div>

        {check.payments.length > 0 && (
          <div className="overflow-hidden rounded-[12px] border bg-card">
            <h2 className="border-b border-[#eef0f3] px-4 py-3 font-heading text-sm font-bold">Ödemeler</h2>
            <ul className="divide-y divide-[#f1f2f5]">
              {check.payments.map((p) => (
                <li key={p.id} className={cn("flex min-h-12 items-center gap-3 px-4 py-2 text-[13px]", p.refundedAt && "text-muted-foreground")}>
                  {p.method === "CASH" ? <Banknote className="size-5 text-iris" aria-hidden /> : <CreditCard className="size-5 text-iris" aria-hidden />}
                  <span className="flex-1">
                    {METHOD[p.method]} · <ClockTime at={p.createdAt} />
                    {p.cashier && ` · ${p.cashier}`}
                    {p.tenderedKurus !== null && p.tenderedKurus > p.amountKurus && (
                      <span className="block text-xs text-muted-foreground">
                        Verilen {formatKurus(p.tenderedKurus)} · para üstü {formatKurus(p.tenderedKurus - p.amountKurus)}
                      </span>
                    )}
                    {p.refundedAt && <span className="block text-[11px] text-[#bd5149]">İade edildi: {p.refundReason}</span>}
                  </span>
                  <span className={cn("font-semibold tabular-nums", p.refundedAt && "line-through")}>{formatKurus(p.amountKurus)}</span>
                  {canVoid && !p.refundedAt && (
                    <Button variant="ghost" size="sm" onClick={() => setRefund(p)}>
                      <Undo2 />
                      İade
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      <aside className="flex flex-col gap-4 lg:sticky lg:top-[76px] lg:self-start">
        <section className="rounded-[12px] border bg-card p-4" aria-label="Toplam">
          <dl className="flex flex-col gap-1.5">
            <Row label="Ara toplam" value={check.subtotalKurus} />
            {check.discounts.map((d) => (
              <div key={d.id} className="flex items-center justify-between gap-2 text-[13px] text-[#28835e]">
                <dt className="flex items-center gap-1">
                  İndirim {d.type === "PERCENT" ? `%${d.value / 100}` : ""} · {d.reason}
                  {open && canVoid && (
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label="İndirimi kaldır"
                      disabled={pending}
                      onClick={() => run(() => removeDiscountAction(d.id), { success: "İndirim kaldırıldı" })}
                    >
                      <X />
                    </Button>
                  )}
                </dt>
                <dd className="tabular-nums">−{formatKurus(d.amountKurus)}</dd>
              </div>
            ))}
            <Row label="Toplam" value={check.totalKurus} strong />
            <Row label="Ödenen" value={check.paidKurus} />
            <div className="mt-2 flex items-center justify-between rounded-[10px] bg-sidebar px-4 py-3 text-white">
              <dt className="text-[13px] font-semibold text-[#aab0bb]">Kalan</dt>
              <dd className="font-heading text-[28px] leading-none font-bold tracking-[-0.03em] tabular-nums">{formatKurus(check.remainingKurus)}</dd>
            </div>
          </dl>
          {open && canVoid && (
            <div className="mt-3 flex flex-wrap gap-2">
              <Button variant="outline" disabled={pending || check.subtotalKurus === 0} onClick={() => setDiscountOpen(true)}>
                <Percent />
                İndirim
              </Button>
              <Button variant="outline" className="text-[#bd5149]" disabled={pending} onClick={() => setVoidCheckOpen(true)}>
                <Ban />
                Hesabı iptal et
              </Button>
            </div>
          )}
        </section>

        {open && check.remainingKurus > 0 && (
          <PaymentForm key={`${check.remainingKurus}-${check.version}`} checkId={check.id} remaining={check.remainingKurus} />
        )}

        {canClose && (
          <Button
            size="lg"
            className="h-16 bg-[#28835e] text-lg text-white hover:bg-[#21704f]"
            disabled={pending}
            onClick={() =>
              run(() => closeCheckAction(check.id), {
                success: `Masa ${check.table.name} kapatıldı`,
                onSuccess: () => router.push(`/sube/${branchId}/kasa`),
              })
            }
          >
            Hesabı kapat
          </Button>
        )}
        {open && check.subtotalKurus === 0 && check.orders.length > 0 && (
          <p className="text-sm text-muted-foreground">Hesaptaki tüm ürünler iptal edildi. Masayı boşaltmak için hesabı iptal edin.</p>
        )}
      </aside>

      {voidItem && <VoidItemDialog item={voidItem} onClose={() => setVoidItem(null)} />}
      {refund && <RefundDialog payment={refund} onClose={() => setRefund(null)} />}
      {discountOpen && <DiscountDialog checkId={check.id} onClose={() => setDiscountOpen(false)} />}
      {voidCheckOpen && (
        <ReasonDialog
          title={`Masa ${check.table.name} hesabı iptal edilsin mi?`}
          description="Tüm kalemler iptal edilir ve masa boşalır. İşlem denetim kaydına yazılır."
          confirmLabel="Hesabı iptal et"
          reasons={["Yanlış masaya açıldı", "Müşteri ayrıldı", "Deneme kaydı"]}
          onClose={() => setVoidCheckOpen(false)}
          onSubmit={(reason, done) =>
            run(() => voidCheckAction({ checkId: check.id, reason }), {
              success: "Hesap iptal edildi",
              onSuccess: () => {
                done();
                router.push(`/sube/${branchId}/kasa`);
              },
            })
          }
        />
      )}
    </main>
  );
}

function Row({ label, value, strong }: { label: string; value: number; strong?: boolean }) {
  return (
    <div className={cn("flex items-center justify-between", strong ? "font-heading text-lg font-bold" : "text-[13px] text-[#59606b]")}>
      <dt>{label}</dt>
      <dd className="tabular-nums">{formatKurus(value)}</dd>
    </div>
  );
}

function PaymentForm({ checkId, remaining }: { checkId: string; remaining: number }) {
  const { pending, run } = useServerAction();
  const [method, setMethod] = useState<"CASH" | "CARD">("CASH");
  const [amount, setAmount] = useState(kurusToInput(remaining));
  const [tendered, setTendered] = useState("");
  const [error, setError] = useState<string | null>(null);

  const amountKurus = parseLiraToKurus(amount);
  const tenderedKurus = tendered.trim() ? parseLiraToKurus(tendered) : null;
  const change = method === "CASH" && amountKurus !== null && tenderedKurus !== null ? tenderedKurus - amountKurus : null;
  const bills = [5000, 10000, 20000, 50000, 100000].filter((b) => amountKurus !== null && b > amountKurus).slice(0, 3);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (amountKurus === null || amountKurus <= 0) return setError("Geçerli bir tutar girin");
    if (amountKurus > remaining) return setError("Kalan tutardan fazla ödeme alınamaz");
    if (tendered.trim() && tenderedKurus === null) return setError("Verilen parayı kontrol edin");
    if (change !== null && change < 0) return setError("Verilen para, ödenen tutardan az");
    run(
      () =>
        addPaymentAction({
          checkId,
          method,
          amountKurus,
          tenderedKurus: method === "CASH" && tenderedKurus !== null ? tenderedKurus : undefined,
        }),
      {
        onSuccess: (r) => {
          import("sonner").then(({ toast }) =>
            toast.success(
              r.changeKurus > 0
                ? `Ödeme alındı. Para üstü: ${formatKurus(r.changeKurus)}`
                : r.remainingKurus === 0
                  ? "Ödeme tamamlandı. Hesabı kapatabilirsiniz."
                  : `Ödeme alındı. Kalan: ${formatKurus(r.remainingKurus)}`,
              { duration: r.changeKurus > 0 ? 10_000 : 4000 },
            ),
          );
        },
      },
    );
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3 rounded-[12px] border bg-card p-4" aria-label="Ödeme al">
      <h2 className="font-heading text-sm font-bold">Ödeme al</h2>
      <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Ödeme yöntemi">
        {(["CASH", "CARD"] as const).map((m) => (
          <button
            key={m}
            type="button"
            role="radio"
            aria-checked={method === m}
            onClick={() => setMethod(m)}
            className={cn(
              "flex h-14 items-center justify-center gap-2 rounded-[10px] border text-[15px] font-semibold transition-colors",
              method === m ? "border-iris bg-iris-soft text-iris-foreground shadow-[0_0_0_1px_var(--iris)]" : "bg-card hover:border-[#c9ccd3]",
            )}
          >
            {m === "CASH" ? <Banknote /> : <CreditCard />}
            {METHOD[m]}
          </button>
        ))}
      </div>
      <Field label="Tutar (₺)" htmlFor="pay-amount">
        <div className="flex gap-2">
          <Input
            id="pay-amount"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            inputMode="decimal"
            className="h-12 text-lg tabular-nums"
          />
          <Button type="button" variant="outline" className="h-12" onClick={() => setAmount(kurusToInput(remaining))}>
            Tamamı
          </Button>
          <Button type="button" variant="outline" className="h-12" onClick={() => setAmount(kurusToInput(Math.ceil(remaining / 2)))}>
            Yarısı
          </Button>
        </div>
      </Field>
      {method === "CASH" && (
        <Field label="Müşterinin verdiği (isteğe bağlı)" htmlFor="pay-tendered">
          <div className="flex flex-wrap gap-2">
            <Input
              id="pay-tendered"
              value={tendered}
              onChange={(e) => setTendered(e.target.value)}
              inputMode="decimal"
              className="h-12 w-32 text-lg tabular-nums"
              placeholder="0,00"
            />
            {bills.map((b) => (
              <Button key={b} type="button" variant="outline" className="h-12" onClick={() => setTendered(kurusToInput(b))}>
                {formatKurus(b).replace(",00", "")}
              </Button>
            ))}
          </div>
        </Field>
      )}
      {change !== null && change >= 0 && (
        <div className="flex items-center justify-between rounded-[10px] bg-[#e9f7f0] px-4 py-3 text-[#1f6a4b]">
          <span className="text-[13px] font-semibold">Para üstü</span>
          <span className="font-heading text-2xl font-bold tabular-nums">{formatKurus(change)}</span>
        </div>
      )}
      {error && <p className="text-sm text-destructive">{error}</p>}
      <Button type="submit" size="lg" className="h-14 text-base" disabled={pending}>
        {pending ? "Kaydediliyor…" : `${METHOD[method]} ödeme al${amountKurus ? ` · ${formatKurus(amountKurus)}` : ""}`}
      </Button>
    </form>
  );
}

function ReasonDialog({
  title,
  description,
  confirmLabel,
  reasons,
  children,
  onClose,
  onSubmit,
}: {
  title: string;
  description?: string;
  confirmLabel: string;
  reasons: string[];
  children?: React.ReactNode;
  onClose: () => void;
  onSubmit: (reason: string, done: () => void) => void;
}) {
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            setSubmitting(true);
            onSubmit(reason, onClose);
            setTimeout(() => setSubmitting(false), 800);
          }}
        >
          {children}
          <Field label="Açıklama" htmlFor="reason">
            <Input id="reason" value={reason} onChange={(e) => setReason(e.target.value)} minLength={3} maxLength={200} required />
          </Field>
          <div className="flex flex-wrap gap-2">
            {reasons.map((r) => (
              <Button key={r} type="button" variant="outline" size="sm" onClick={() => setReason(r)}>
                {r}
              </Button>
            ))}
          </div>
          <DialogFooter>
            <Button type="submit" variant="destructive" disabled={submitting || reason.trim().length < 3}>
              {confirmLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function VoidItemDialog({ item, onClose }: { item: Item; onClose: () => void }) {
  const { run } = useServerAction();
  const max = item.quantity - item.voidedQuantity;
  const [quantity, setQuantity] = useState(max);
  return (
    <ReasonDialog
      title={`${item.name} iptal edilsin mi?`}
      description="İptal denetim kaydına yazılır ve raporlarda görünür."
      confirmLabel={`${quantity} adet iptal et`}
      reasons={["Yanlış sipariş", "Müşteri vazgeçti", "Ürün bitti", "Hatalı hazırlandı"]}
      onClose={onClose}
      onSubmit={(reason, done) =>
        run(() => voidOrderItemAction({ orderItemId: item.id, quantity, reason }), { success: "Kalem iptal edildi", onSuccess: done })
      }
    >
      {max > 1 && (
        <Field label="Adet">
          <div className="flex items-center gap-3">
            <Button type="button" variant="outline" size="icon-lg" onClick={() => setQuantity((q) => Math.max(1, q - 1))} aria-label="Azalt">
              −
            </Button>
            <span className="w-10 text-center text-lg font-semibold tabular-nums">{quantity}</span>
            <Button type="button" variant="outline" size="icon-lg" onClick={() => setQuantity((q) => Math.min(max, q + 1))} aria-label="Arttır">
              +
            </Button>
            <span className="text-sm text-muted-foreground">/ {max}</span>
          </div>
        </Field>
      )}
    </ReasonDialog>
  );
}

function RefundDialog({ payment, onClose }: { payment: Payment; onClose: () => void }) {
  const { run } = useServerAction();
  return (
    <ReasonDialog
      title={`${formatKurus(payment.amountKurus)} ${METHOD[payment.method].toLocaleLowerCase("tr")} ödeme iade edilsin mi?`}
      description="Parayı müşteriye geri verdikten sonra onaylayın. İade denetim kaydına yazılır ve cirodan düşülür."
      confirmLabel="İade et"
      reasons={["Müşteri şikayeti", "Yanlış tutar", "Çift ödeme"]}
      onClose={onClose}
      onSubmit={(reason, done) =>
        run(() => refundPaymentAction({ paymentId: payment.id, reason }), { success: "Ödeme iade edildi", onSuccess: done })
      }
    />
  );
}

function DiscountDialog({ checkId, onClose }: { checkId: string; onClose: () => void }) {
  const { run } = useServerAction();
  const [type, setType] = useState<"PERCENT" | "AMOUNT">("PERCENT");
  const [value, setValue] = useState("10");
  const parsed =
    type === "PERCENT"
      ? (() => {
          const k = parseLiraToKurus(value); // "12,5" → 1250 = %12,5 baz puan
          return k === null ? null : k;
        })()
      : parseLiraToKurus(value);
  return (
    <ReasonDialog
      title="İndirim uygula"
      description="İndirim denetim kaydına yazılır."
      confirmLabel="İndirimi uygula"
      reasons={["İkram", "Müdavim", "Personel", "Gecikme telafisi"]}
      onClose={onClose}
      onSubmit={(reason, done) => {
        if (parsed === null || parsed <= 0) {
          import("sonner").then(({ toast }) => toast.error("Geçerli bir değer girin"));
          return;
        }
        run(() => applyDiscountAction({ checkId, type, value: parsed, reason }), { success: "İndirim uygulandı", onSuccess: done });
      }}
    >
      <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="İndirim türü">
        {(
          [
            ["PERCENT", "Yüzde (%)"],
            ["AMOUNT", "Tutar (₺)"],
          ] as const
        ).map(([t, label]) => (
          <button
            key={t}
            type="button"
            role="radio"
            aria-checked={type === t}
            onClick={() => setType(t)}
            className={cn(
              "h-11 rounded-[8px] border text-[13px] font-semibold transition-colors",
              type === t ? "border-iris bg-iris-soft text-iris-foreground shadow-[0_0_0_1px_var(--iris)]" : "hover:border-[#c9ccd3]",
            )}
          >
            {label}
          </button>
        ))}
      </div>
      <Field label={type === "PERCENT" ? "Yüzde" : "Tutar (₺)"} htmlFor="disc-value">
        <div className="flex flex-wrap gap-2">
          <Input id="disc-value" value={value} onChange={(e) => setValue(e.target.value)} inputMode="decimal" className="h-11 w-28" />
          {type === "PERCENT" &&
            ["10", "20", "50", "100"].map((p) => (
              <Button key={p} type="button" variant="outline" className="h-11" onClick={() => setValue(p)}>
                %{p}
              </Button>
            ))}
        </div>
      </Field>
    </ReasonDialog>
  );
}
