"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ChevronLeft, MessageSquarePlus, Minus, Plus, Receipt, Search, Send, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ClockTime } from "@/components/branch/elapsed";
import { useServerAction } from "@/hooks/use-server-action";
import { formatKurus } from "@/lib/money";
import { cn } from "@/lib/utils";
import { sendOrderAction, setBillRequestedAction } from "@/features/checks/actions";
import type { CheckDetail } from "@/server/services/checks";

interface MenuItem {
  id: string;
  name: string;
  priceKurus: number;
  soldOut: boolean;
}
interface Category {
  id: string;
  name: string;
  items: MenuItem[];
}
interface CartLine {
  menuItemId: string;
  quantity: number;
  note: string;
}
interface Cart {
  requestId: string;
  lines: CartLine[];
}

const emptyCart = (): Cart => ({ requestId: crypto.randomUUID(), lines: [] });

/**
 * Sepet tarayıcıda (localStorage) masa bazında saklanır: sayfa yenilense ya da başka masaya
 * geçilse kaybolmaz. İstek kimliği sepetle birlikte saklanır; gönderim ağ hatasıyla yarıda kalıp
 * tekrar denenirse sunucu aynı siparişi ikinci kez yazmaz.
 */
function useCart(tableId: string) {
  const key = `menuce:sepet:${tableId}`;
  const [cart, setCart] = useState<Cart | null>(null);
  useEffect(() => {
    let stored: Cart | null = null;
    try {
      stored = JSON.parse(localStorage.getItem(key) ?? "null") as Cart | null;
    } catch {}
    // eslint-disable-next-line react-hooks/set-state-in-effect -- tarayıcı deposundan ilk yükleme
    setCart(stored && Array.isArray(stored.lines) ? stored : emptyCart());
  }, [key]);
  useEffect(() => {
    if (cart) localStorage.setItem(key, JSON.stringify(cart));
  }, [key, cart]);
  return [cart ?? { requestId: "", lines: [] }, setCart as (fn: (c: Cart) => Cart) => void, cart !== null] as const;
}

export function OrderScreen({
  branchId,
  table,
  check,
  menu,
}: {
  branchId: string;
  table: { id: string; name: string; section: string };
  check: CheckDetail | null;
  menu: Category[];
}) {
  const { pending, run } = useServerAction();
  const [cart, setCart, ready] = useCart(table.id);
  const [category, setCategory] = useState<string | null>(menu[0]?.id ?? null);
  const [query, setQuery] = useState("");
  const [noteFor, setNoteFor] = useState<string | null>(null);

  const items = useMemo(() => new Map(menu.flatMap((c) => c.items).map((i) => [i.id, i])), [menu]);
  const q = query.trim().toLocaleLowerCase("tr");
  const visible = q
    ? menu.flatMap((c) => c.items).filter((i) => i.name.toLocaleLowerCase("tr").includes(q))
    : (menu.find((c) => c.id === category)?.items ?? []);

  // Menüden kalkan / tükenen ürünler sepette işaretlenir
  const lines = cart.lines.map((l) => ({ ...l, item: items.get(l.menuItemId) }));
  const blocked = lines.filter((l) => !l.item || l.item.soldOut);
  const cartTotal = lines.reduce((s, l) => s + (l.item ? l.item.priceKurus * l.quantity : 0), 0);
  const cartCount = lines.reduce((s, l) => s + l.quantity, 0);

  const add = (id: string) =>
    setCart((c) => {
      const found = c.lines.find((l) => l.menuItemId === id && !l.note);
      return {
        ...c,
        lines: found
          ? c.lines.map((l) => (l === found ? { ...l, quantity: Math.min(l.quantity + 1, 99) } : l))
          : [...c.lines, { menuItemId: id, quantity: 1, note: "" }],
      };
    });
  const change = (index: number, delta: number) =>
    setCart((c) => ({
      ...c,
      lines: c.lines
        .map((l, i) => (i === index ? { ...l, quantity: Math.min(l.quantity + delta, 99) } : l))
        .filter((l) => l.quantity > 0),
    }));
  const setNote = (index: number, note: string) =>
    setCart((c) => ({ ...c, lines: c.lines.map((l, i) => (i === index ? { ...l, note } : l)) }));

  function send() {
    run(
      () =>
        sendOrderAction({
          branchId,
          tableId: table.id,
          clientRequestId: cart.requestId,
          items: cart.lines.map((l) => ({ menuItemId: l.menuItemId, quantity: l.quantity, note: l.note })),
        }),
      {
        success: "Kasaya gönderildi",
        onSuccess: () => {
          setCart(() => emptyCart());
          setNoteFor(null);
        },
      },
    );
  }

  const billRequested = check?.status === "BILL_REQUESTED";

  return (
    <main className="grid w-full flex-1 items-start gap-4 px-3 pt-4 pb-12 sm:px-5 lg:grid-cols-[minmax(0,1fr)_400px]">
      <section className="flex min-w-0 flex-col gap-3">
        <div className="flex items-center gap-3">
          <Button variant="outline" size="icon-lg" aria-label="Masalara dön" nativeButton={false} render={<Link href={`/sube/${branchId}/garson`} />}>
            <ChevronLeft />
          </Button>
          <div className="min-w-0">
            <span className="block font-mono text-[9px] tracking-[0.08em] text-[#959ca6]">{table.section.toLocaleUpperCase("tr")}</span>
            <h1 className="font-heading text-[24px] leading-none font-bold tracking-[-0.03em]">Masa {table.name}</h1>
          </div>
          {check && (
            <span
              className={cn(
                "ml-auto rounded-[5px] px-2 py-1 text-[11px] font-semibold",
                billRequested ? "bg-[#e6a33a] text-white" : "bg-iris-soft text-iris-foreground",
              )}
            >
              {billRequested ? "Hesap istendi" : "Açık hesap"}
            </span>
          )}
        </div>

        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Ürün ara"
            aria-label="Ürün ara"
            className="h-11 bg-card pl-9 text-sm"
          />
        </div>

        {!q && (
          <div className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]">
            {menu.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setCategory(c.id)}
                aria-pressed={category === c.id}
                className={cn(
                  "min-h-10 shrink-0 rounded-[8px] border px-3.5 text-[13px] font-semibold whitespace-nowrap transition-colors",
                  category === c.id ? "border-foreground bg-foreground text-white" : "bg-card text-[#454c57] hover:border-[#c9ccd3]",
                )}
              >
                {c.name}
              </button>
            ))}
          </div>
        )}

        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
          {visible.map((i) => {
            const inCart = cart.lines.filter((l) => l.menuItemId === i.id).reduce((s, l) => s + l.quantity, 0);
            return (
              <li key={i.id}>
                <button
                  type="button"
                  disabled={i.soldOut || !ready}
                  onClick={() => add(i.id)}
                  className={cn(
                    "relative flex h-[92px] w-full flex-col justify-between rounded-[12px] border bg-card p-3 text-left transition-[transform,border-color] active:scale-[0.97]",
                    i.soldOut ? "cursor-not-allowed bg-[#fafbfc] opacity-60" : "hover:border-[#c9c5f6]",
                    inCart > 0 && "border-iris bg-[#fbfbff] shadow-[0_0_0_1px_var(--iris)]",
                  )}
                >
                  <span className="line-clamp-2 text-[13px] leading-snug font-semibold">{i.name}</span>
                  <span className="flex items-center justify-between gap-1">
                    <span className="font-heading text-[15px] font-bold tabular-nums">{formatKurus(i.priceKurus)}</span>
                    {i.soldOut && <span className="rounded-[5px] bg-[#fff4df] px-1.5 py-0.5 text-[10px] font-semibold text-[#b4771c]">Tükendi</span>}
                  </span>
                  {inCart > 0 && (
                    <span className="absolute -top-2 -right-2 flex size-7 items-center justify-center rounded-full bg-iris text-sm font-bold text-white shadow-[0_0_0_3px_var(--background)]">
                      {inCart}
                    </span>
                  )}
                </button>
              </li>
            );
          })}
          {visible.length === 0 && <li className="col-span-full rounded-[10px] border border-dashed bg-card py-8 text-center text-sm text-muted-foreground">Ürün bulunamadı.</li>}
        </ul>
      </section>

      <aside className="flex flex-col gap-4 lg:sticky lg:top-[76px] lg:self-start">
        <section className="overflow-hidden rounded-[12px] border bg-card" aria-label="Sepet">
          <header className="flex min-h-12 items-center justify-between border-b border-[#eef0f3] px-4 py-2">
            <h2 className="flex items-center gap-2 font-heading text-sm font-bold">
              Yeni sipariş
              {cartCount > 0 && <span className="rounded-full bg-iris px-2 text-[11px] leading-5 text-white tabular-nums">{cartCount}</span>}
            </h2>
            {cart.lines.length > 0 && (
              <Button variant="ghost" size="sm" onClick={() => setCart(() => emptyCart())}>
                <Trash2 />
                Temizle
              </Button>
            )}
          </header>
          {cart.lines.length === 0 ? (
            <p className="px-4 py-6 text-center text-[13px] text-muted-foreground">Ürünlere dokunarak sepete ekleyin.</p>
          ) : (
            <ul className="divide-y divide-[#f1f2f5]">
              {lines.map((l, index) => (
                <li key={`${l.menuItemId}-${index}`} className={cn("px-4 py-2.5", (!l.item || l.item.soldOut) && "bg-[#fff0ef]")}>
                  <div className="flex items-center gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[13px] font-semibold">{l.item?.name ?? "Menüden kalkmış ürün"}</div>
                      <div className="text-xs text-muted-foreground tabular-nums">
                        {l.item ? formatKurus(l.item.priceKurus * l.quantity) : "—"}
                        {l.item?.soldOut && <span className="ml-2 font-semibold text-[#bd5149]">Tükendi</span>}
                      </div>
                    </div>
                    <Button variant="outline" size="icon-lg" aria-label="Azalt" onClick={() => change(index, -1)}>
                      <Minus />
                    </Button>
                    <span className="w-6 text-center font-semibold tabular-nums">{l.quantity}</span>
                    <Button variant="outline" size="icon-lg" aria-label="Arttır" onClick={() => change(index, +1)}>
                      <Plus />
                    </Button>
                    <Button
                      variant={l.note ? "secondary" : "ghost"}
                      size="icon-lg"
                      aria-label="Not ekle"
                      onClick={() => setNoteFor(noteFor === `${index}` ? null : `${index}`)}
                    >
                      <MessageSquarePlus />
                    </Button>
                  </div>
                  {(noteFor === `${index}` || l.note) && (
                    <Input
                      value={l.note}
                      onChange={(e) => setNote(index, e.target.value)}
                      placeholder="Not (ör. acısız, az pişmiş)"
                      maxLength={140}
                      className="mt-2"
                      autoFocus={noteFor === `${index}`}
                    />
                  )}
                </li>
              ))}
            </ul>
          )}
          <footer className="flex flex-col gap-2 border-t border-[#eef0f3] bg-[#fafbfc] p-3">
            {blocked.length > 0 && (
              <p className="text-xs text-[#bd5149]">Tükenen veya menüden kalkan ürünleri sepetten çıkarın.</p>
            )}
            <Button size="lg" className="h-14 text-[15px]" disabled={pending || cart.lines.length === 0 || blocked.length > 0} onClick={send}>
              <Send />
              {pending ? "Gönderiliyor…" : `Kasaya gönder${cartCount ? ` · ${cartCount} ürün · ${formatKurus(cartTotal)}` : ""}`}
            </Button>
          </footer>
        </section>

        {check && (
          <section className="overflow-hidden rounded-[12px] border bg-card" aria-label="Gönderilen siparişler">
            <header className="flex min-h-12 items-center justify-between border-b border-[#eef0f3] px-4 py-2">
              <h2 className="font-heading text-sm font-bold">Masanın hesabı</h2>
              <span className="font-heading text-lg font-bold tabular-nums">{formatKurus(check.totalKurus)}</span>
            </header>
            <ol className="divide-y divide-[#f1f2f5]">
              {check.orders.map((o) => (
                <li key={o.id} className="px-4 py-2.5 text-[13px]">
                  <div className="mb-1 font-mono text-[10px] text-[#9aa1ab]">
                    <ClockTime at={o.createdAt} /> {o.createdBy && `· ${o.createdBy}`}
                  </div>
                  <ul className="flex flex-col gap-0.5">
                    {o.items.map((i) => (
                      <li key={i.id} className={cn("flex justify-between gap-2", i.voidedQuantity === i.quantity && "text-muted-foreground line-through")}>
                        <span>
                          {i.quantity - i.voidedQuantity || i.quantity} × {i.name}
                          {i.note && <span className="text-muted-foreground"> ({i.note})</span>}
                          {i.voidedQuantity > 0 && i.voidedQuantity < i.quantity && (
                            <span className="text-muted-foreground"> · {i.voidedQuantity} iptal</span>
                          )}
                        </span>
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ol>
            <footer className="border-t border-[#eef0f3] bg-[#fafbfc] p-3">
              <Button
                variant={billRequested ? "outline" : "default"}
                size="lg"
                className={cn("h-12 w-full", !billRequested && "bg-[#e6a33a] text-white hover:bg-[#d08f28]")}
                disabled={pending}
                onClick={() =>
                  run(() => setBillRequestedAction(check.id, !billRequested), {
                    success: billRequested ? "Hesap isteği geri alındı" : "Kasaya bildirildi: hesap istendi",
                  })
                }
              >
                <Receipt />
                {billRequested ? "Hesap isteğini geri al" : "Hesap istendi"}
              </Button>
            </footer>
          </section>
        )}
      </aside>
    </main>
  );
}
