"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  CheckCircle2,
  ChevronRight,
  Clock3,
  Loader2,
  Minus,
  Plus,
  ShoppingBag,
  Trash2,
  XCircle,
} from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from "@/components/ui/sheet";
import { formatKurus } from "@/lib/money";
import { cn } from "@/lib/utils";
import type {
  PublicCategory,
  PublicMenuItem,
} from "@/server/services/public/menu";
import type { PublicOrderStatus } from "@/server/services/public/table-order";
import type { ActionResult } from "@/server/action";

/**
 * Masa QR'ından sipariş: sepet, gönderim ve onay durumu.
 * Menü bileşenleri `useOrdering()` null döndüğünde (şube QR'ı, panel önizlemesi) sipariş
 * düğmelerini hiç göstermez.
 */

export interface TableAddress {
  r: string;
  b: string;
  token: string;
}

interface CartLine {
  item: PublicMenuItem;
  quantity: number;
  note: string;
}

interface OrderingApi {
  tableName: string;
  /** Şubede QR'dan sipariş açık mı; kapalıysa yalnızca masa adı gösterilir */
  enabled: boolean;
  lines: CartLine[];
  qty: (itemId: string) => number;
  add: (item: PublicMenuItem, quantity: number, note: string) => void;
  setQty: (itemId: string, quantity: number) => void;
  openCart: () => void;
}

const OrderingContext = createContext<OrderingApi | null>(null);
export const useOrdering = () => useContext(OrderingContext);

type Actions = {
  submit: (
    address: TableAddress,
    input: unknown,
  ) => Promise<ActionResult<PublicOrderStatus>>;
  list: (address: TableAddress) => Promise<ActionResult<PublicOrderStatus[]>>;
};

const MAX_QTY = 20;
const POLL_MS = 6000;

export function OrderingProvider({
  address,
  tableName,
  enabled,
  categories,
  initialOrders,
  actions,
  children,
}: {
  address: TableAddress;
  tableName: string;
  enabled: boolean;
  categories: PublicCategory[];
  initialOrders: PublicOrderStatus[];
  actions: Actions;
  children: React.ReactNode;
}) {
  const storageKey = `menuce:sepet:${address.token}`;
  const byId = useMemo(
    () => new Map(categories.flatMap((c) => c.items).map((i) => [i.id, i])),
    [categories],
  );
  const [lines, setLines] = useState<CartLine[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);
  const [orders, setOrders] = useState(initialOrders);

  // Sepet, sayfa yenilense de kaybolmasın (yalnızca bu masa için). Menüden kalkan/tükenen ürün düşer.
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey) ?? "[]") as {
        id: string;
        q: number;
        n: string;
      }[];
      const restored = saved
        .map((s) => ({
          item: byId.get(s.id),
          quantity: Math.min(MAX_QTY, Math.max(1, s.q | 0)),
          note: String(s.n ?? "").slice(0, 140),
        }))
        .filter((l): l is CartLine => !!l.item && !l.item.soldOut);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- tarayıcı deposundan ilk yükleme
      setLines(restored);
    } catch {
      /* bozuk kayıt: boş sepet */
    }
    setLoaded(true);
  }, [storageKey, byId]);
  useEffect(() => {
    if (!loaded) return;
    try {
      localStorage.setItem(
        storageKey,
        JSON.stringify(
          lines.map((l) => ({ id: l.item.id, q: l.quantity, n: l.note })),
        ),
      );
    } catch {
      /* gizli sekme: depolama yok */
    }
  }, [lines, loaded, storageKey]);

  // Bekleyen istek varken durumu yokla (sekme görünürken)
  const pending = orders.some((o) => o.status === "PENDING");
  useEffect(() => {
    if (!pending) return;
    const tick = async () => {
      if (document.visibilityState !== "visible") return;
      const res = await actions.list(address).catch(() => null);
      if (res?.ok) setOrders(res.data);
    };
    const id = setInterval(tick, POLL_MS);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [pending, actions, address]);

  const api = useMemo<OrderingApi>(
    () => ({
      tableName,
      enabled,
      lines,
      qty: (id) => lines.find((l) => l.item.id === id)?.quantity ?? 0,
      add: (item, quantity, note) =>
        setLines((ls) => {
          const existing = ls.find((l) => l.item.id === item.id);
          if (!existing) return [...ls, { item, quantity, note: note.trim() }];
          return ls.map((l) =>
            l.item.id === item.id
              ? {
                  ...l,
                  quantity: Math.min(MAX_QTY, l.quantity + quantity),
                  note: note.trim() || l.note,
                }
              : l,
          );
        }),
      setQty: (id, quantity) =>
        setLines((ls) =>
          quantity <= 0
            ? ls.filter((l) => l.item.id !== id)
            : ls.map((l) =>
                l.item.id === id
                  ? { ...l, quantity: Math.min(MAX_QTY, quantity) }
                  : l,
              ),
        ),
      openCart: () => setCartOpen(true),
    }),
    [tableName, enabled, lines],
  );

  return (
    <OrderingContext.Provider value={api}>
      {children}
      {enabled && (
        <>
          <CartBar
            lines={lines}
            orders={orders}
            onOpen={() => setCartOpen(true)}
          />
          <CartSheet
            open={cartOpen}
            onOpenChange={setCartOpen}
            address={address}
            lines={lines}
            orders={orders}
            submit={actions.submit}
            onSent={(status) => {
              setOrders((os) => [
                status,
                ...os.filter((o) => o.id !== status.id),
              ]);
              setLines([]);
            }}
            setLines={setLines}
          />
        </>
      )}
    </OrderingContext.Provider>
  );
}

/** Menünün üstünde: hangi masada olunduğu ve sipariş verilebilir mi. */
export function TableBanner() {
  const o = useOrdering();
  if (!o) return null;
  return (
    <div className="mx-auto w-full max-w-2xl px-5 pt-3">
      <div className="flex items-center gap-3 rounded-[var(--m-r-img)] border border-[var(--m-line)] bg-[var(--m-card)] px-4 py-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-[var(--m-r-img)] bg-[var(--brand)] font-heading text-[15px] font-bold text-[var(--brand-fg)]">
          {o.tableName.length <= 3 ? (
            o.tableName
          ) : (
            <ShoppingBag className="size-5" aria-hidden />
          )}
        </span>
        <div className="min-w-0">
          <p className="truncate font-heading text-[15px] font-bold">
            Masa {o.tableName}
          </p>
          <p className="text-[13px] leading-snug text-[var(--m-mut)]">
            {o.enabled
              ? "Ürüne dokunup sepete ekleyin; siparişiniz garson onayıyla mutfağa gider."
              : "Sipariş için lütfen garsonumuzu çağırın."}
          </p>
        </div>
      </div>
    </div>
  );
}

/** Ürün listesinde sepetteki adet. */
export function InCartBadge({ itemId }: { itemId: string }) {
  const o = useOrdering();
  const n = o?.qty(itemId) ?? 0;
  if (!n) return null;
  return (
    <span className="rounded-[var(--m-r-pill)] bg-[var(--brand)] px-2 py-0.5 text-[11px] font-bold text-[var(--brand-fg)] tabular-nums">
      Sepette {n}
    </span>
  );
}

/** Ürün panelinin altındaki "sepete ekle" bölümü. */
export function AddToCart({
  item,
  onAdded,
}: {
  item: PublicMenuItem;
  onAdded: () => void;
}) {
  const o = useOrdering();
  const [qty, setQty] = useState(1);
  const [note, setNote] = useState("");
  if (!o?.enabled || item.soldOut) return null;
  const inCart = o.qty(item.id);
  return (
    <div className="flex flex-col gap-3 border-t border-[var(--m-line)] pt-4">
      <label className="flex flex-col gap-1.5">
        <span className="text-[13px] font-semibold">Not (isteğe bağlı)</span>
        <input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={140}
          placeholder="ör. Acısız olsun"
          className="h-11 rounded-[var(--m-r-img)] border border-[var(--m-line)] bg-[var(--m-bg)] px-3 text-[15px] outline-none placeholder:text-[var(--m-mut)] focus:border-[var(--brand)]"
        />
      </label>
      <div className="flex items-center gap-3">
        <Stepper value={qty} onChange={setQty} min={1} label={item.name} />
        <button
          type="button"
          onClick={() => {
            o.add(item, qty, note);
            onAdded();
          }}
          className="flex h-12 flex-1 items-center justify-center gap-2 rounded-[var(--m-r-pill)] bg-[var(--brand)] px-4 text-[15px] font-bold text-[var(--brand-fg)] active:scale-[0.98]"
        >
          Sepete ekle · {formatKurus(item.priceKurus * qty)}
        </button>
      </div>
      {inCart > 0 && (
        <p className="text-center text-[12px] text-[var(--m-mut)]">
          Sepetinizde zaten {inCart} adet var.
        </p>
      )}
    </div>
  );
}

function Stepper({
  value,
  onChange,
  min,
  label,
}: {
  value: number;
  onChange: (v: number) => void;
  min: number;
  label: string;
}) {
  const btn =
    "grid size-10 place-items-center rounded-[var(--m-r-pill)] border border-[var(--m-line)] bg-[var(--m-card)] disabled:opacity-40 active:scale-95";
  return (
    <div
      className="flex items-center gap-1"
      role="group"
      aria-label={`${label} adedi`}
    >
      <button
        type="button"
        className={btn}
        onClick={() => onChange(value - 1)}
        disabled={value <= min}
        aria-label="Bir azalt"
      >
        {value <= 1 && min === 0 ? (
          <Trash2 className="size-4" aria-hidden />
        ) : (
          <Minus className="size-4" aria-hidden />
        )}
      </button>
      <span
        className="w-8 text-center text-[16px] font-bold tabular-nums"
        aria-live="polite"
      >
        {value}
      </span>
      <button
        type="button"
        className={btn}
        onClick={() => onChange(value + 1)}
        disabled={value >= MAX_QTY}
        aria-label="Bir artır"
      >
        <Plus className="size-4" aria-hidden />
      </button>
    </div>
  );
}

function CartBar({
  lines,
  orders,
  onOpen,
}: {
  lines: CartLine[];
  orders: PublicOrderStatus[];
  onOpen: () => void;
}) {
  const count = lines.reduce((n, l) => n + l.quantity, 0);
  const total = lines.reduce((s, l) => s + l.item.priceKurus * l.quantity, 0);
  const pending = orders.filter((o) => o.status === "PENDING").length;
  if (!count && !orders.length) return null;
  return (
    <>
      {/* Sabit çubuk sayfanın sonunu örtmesin */}
      <div className="h-24" aria-hidden />
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <button
          type="button"
          onClick={onOpen}
          className={cn(
            "pointer-events-auto mx-auto flex h-14 w-full max-w-xl items-center gap-3 rounded-[var(--m-r-pill)] px-5 text-left shadow-[0_12px_32px_-10px_rgba(0,0,0,.45)] active:scale-[0.99]",
            count
              ? "bg-[var(--brand)] text-[var(--brand-fg)]"
              : "border border-[var(--m-line)] bg-[var(--m-card)] text-[var(--m-fg)]",
          )}
        >
          {count ? (
            <>
              <span className="grid size-8 place-items-center rounded-full bg-black/15 text-[14px] font-bold tabular-nums">
                {count}
              </span>
              <span className="flex-1 text-[15px] font-bold">Sepeti gör</span>
              <span className="text-[15px] font-bold tabular-nums">
                {formatKurus(total)}
              </span>
            </>
          ) : (
            <>
              {pending ? (
                <Clock3
                  className="size-5 shrink-0 text-[#c27c0e]"
                  aria-hidden
                />
              ) : (
                <CheckCircle2
                  className="size-5 shrink-0 text-[#1f9d63]"
                  aria-hidden
                />
              )}
              <span className="flex-1 text-[15px] font-semibold">
                {pending
                  ? `${pending} sipariş garson onayı bekliyor`
                  : "Siparişleriniz"}
              </span>
              <ChevronRight className="size-5 opacity-60" aria-hidden />
            </>
          )}
        </button>
      </div>
    </>
  );
}

function CartSheet({
  open,
  onOpenChange,
  address,
  lines,
  orders,
  submit,
  onSent,
  setLines,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  address: TableAddress;
  lines: CartLine[];
  orders: PublicOrderStatus[];
  submit: Actions["submit"];
  onSent: (s: PublicOrderStatus) => void;
  setLines: React.Dispatch<React.SetStateAction<CartLine[]>>;
}) {
  const [note, setNote] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Aynı sepet yeniden gönderilirse (ağ hatası, çift dokunma) sunucu ikinci istek yazmaz
  const requestId = useRef<string | null>(null);
  const total = lines.reduce((s, l) => s + l.item.priceKurus * l.quantity, 0);

  const setQty = useCallback(
    (id: string, q: number) => {
      requestId.current = null;
      setLines((ls) =>
        q <= 0
          ? ls.filter((l) => l.item.id !== id)
          : ls.map((l) =>
              l.item.id === id ? { ...l, quantity: Math.min(MAX_QTY, q) } : l,
            ),
      );
    },
    [setLines],
  );

  async function send() {
    setSending(true);
    setError(null);
    requestId.current ??= crypto.randomUUID();
    const res = await submit(address, {
      clientRequestId: requestId.current,
      note,
      items: lines.map((l) => ({
        menuItemId: l.item.id,
        quantity: l.quantity,
        note: l.note || undefined,
      })),
    }).catch(() => ({
      ok: false as const,
      error: "Bağlantı kurulamadı. Tekrar deneyin.",
    }));
    setSending(false);
    if (res.ok) {
      requestId.current = null;
      setNote("");
      onSent(res.data);
    } else {
      setError(res.error);
      // Ret kesinse (tükendi vb.) kullanıcı sepeti düzeltip yeni istek gönderir
      if (!/Bağlantı/.test(res.error)) requestId.current = null;
    }
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
        className="mx-auto max-h-[92svh] w-full max-w-2xl gap-0 overflow-y-auto rounded-t-[var(--m-r)] border-0 bg-[var(--m-card)] p-0 text-[var(--m-fg)]"
      >
        <div
          className="mx-auto mt-3 h-1.5 w-10 rounded-full bg-[var(--m-line)]"
          aria-hidden
        />
        <div className="flex flex-col gap-5 px-5 pt-4 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
          <div>
            <SheetTitle className="font-heading text-[22px] font-bold tracking-[-0.02em] text-[var(--m-fg)]">
              {lines.length ? "Sepetiniz" : "Siparişleriniz"}
            </SheetTitle>
            <SheetDescription className="mt-1 text-[13px] text-[var(--m-mut)]">
              Siparişiniz önce garsonumuza gider; onaylanınca hazırlanmaya
              başlar. Ödemeyi masada yaparsınız.
            </SheetDescription>
          </div>

          {lines.length > 0 && (
            <>
              <ul className="divide-y divide-[var(--m-line)] rounded-[var(--m-r-img)] border border-[var(--m-line)]">
                {lines.map((l) => (
                  <li
                    key={l.item.id}
                    className="flex items-center gap-3 px-3 py-3"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[15px] font-semibold">
                        {l.item.name}
                      </p>
                      <p className="text-[13px] text-[var(--m-mut)] tabular-nums">
                        {formatKurus(l.item.priceKurus * l.quantity)}
                        {l.note && <span className="ml-1.5">· {l.note}</span>}
                      </p>
                    </div>
                    <Stepper
                      value={l.quantity}
                      min={0}
                      onChange={(q) => setQty(l.item.id, q)}
                      label={l.item.name}
                    />
                  </li>
                ))}
              </ul>
              <label className="flex flex-col gap-1.5">
                <span className="text-[13px] font-semibold">
                  Siparişe not (isteğe bağlı)
                </span>
                <textarea
                  value={note}
                  onChange={(e) => {
                    setNote(e.target.value);
                    requestId.current = null;
                  }}
                  maxLength={200}
                  rows={2}
                  placeholder="ör. Çocuk sandalyesi rica ediyoruz"
                  className="resize-none rounded-[var(--m-r-img)] border border-[var(--m-line)] bg-[var(--m-bg)] px-3 py-2.5 text-[15px] outline-none placeholder:text-[var(--m-mut)] focus:border-[var(--brand)]"
                />
              </label>
              {error && (
                <p
                  role="alert"
                  className="rounded-[var(--m-r-img)] bg-[#fdecea] px-3 py-2.5 text-[14px] font-medium text-[#a8322a]"
                >
                  {error}
                </p>
              )}
              <button
                type="button"
                onClick={send}
                disabled={sending}
                className="flex h-14 items-center justify-center gap-2 rounded-[var(--m-r-pill)] bg-[var(--brand)] px-5 text-[16px] font-bold text-[var(--brand-fg)] disabled:opacity-70 active:scale-[0.99]"
              >
                {sending && (
                  <Loader2 className="size-5 animate-spin" aria-hidden />
                )}
                {sending
                  ? "Gönderiliyor…"
                  : `Siparişi gönder · ${formatKurus(total)}`}
              </button>
            </>
          )}

          {orders.length > 0 && (
            <section
              aria-label="Gönderilen siparişler"
              className="flex flex-col gap-2"
            >
              {lines.length > 0 && (
                <h3 className="font-heading text-[15px] font-bold">
                  Gönderilenler
                </h3>
              )}
              <ul className="flex flex-col gap-2" aria-live="polite">
                {orders.map((o) => (
                  <OrderStatusRow key={o.id} order={o} />
                ))}
              </ul>
            </section>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}

const time = (d: Date) =>
  new Date(d).toLocaleTimeString("tr-TR", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Istanbul",
  });

function OrderStatusRow({ order }: { order: PublicOrderStatus }) {
  const s = {
    PENDING: {
      icon: <Clock3 className="size-5 text-[#c27c0e]" aria-hidden />,
      title: "Garson onayı bekleniyor",
      tone: "bg-[#fff6e6]",
    },
    ACCEPTED: {
      icon: <CheckCircle2 className="size-5 text-[#1f9d63]" aria-hidden />,
      title: "Onaylandı, hazırlanıyor",
      tone: "bg-[#e9f7f0]",
    },
    REJECTED: {
      icon: <XCircle className="size-5 text-[#c2412f]" aria-hidden />,
      title: "Sipariş alınamadı",
      tone: "bg-[#fdecea]",
    },
  }[order.status];
  return (
    <li
      className={cn(
        "flex items-start gap-3 rounded-[var(--m-r-img)] px-3 py-3 text-[#1d1d1f]",
        s.tone,
      )}
    >
      <span className="mt-0.5">{s.icon}</span>
      <div className="min-w-0 flex-1">
        <p className="text-[14px] font-semibold">{s.title}</p>
        <p className="text-[12px] text-[#5b5b63] tabular-nums">
          {time(order.createdAt)} · {order.itemCount} ürün ·{" "}
          {formatKurus(order.totalKurus)}
        </p>
        {order.status === "REJECTED" && order.rejectReason && (
          <p className="mt-1 text-[13px]">“{order.rejectReason}”</p>
        )}
      </div>
      {order.status === "PENDING" && (
        <Loader2
          className="mt-1 size-4 animate-spin text-[#c27c0e]"
          aria-label="Bekleniyor"
        />
      )}
    </li>
  );
}
