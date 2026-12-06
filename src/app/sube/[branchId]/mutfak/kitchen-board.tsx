"use client";

import {
  useEffect,
  useId,
  useOptimistic,
  useState,
  useTransition,
} from "react";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  pointerWithin,
  rectIntersection,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { toast } from "sonner";
import {
  ChefHat,
  Flame,
  GripVertical,
  QrCode,
  RotateCcw,
  Check,
  Clock,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { playChime, unlockAudio } from "@/components/branch/alert-sound";
import { Elapsed } from "@/components/branch/elapsed";
import { useLiveEvent } from "@/components/branch/live-events";
import { setKitchenStatusAction } from "@/features/kitchen/actions";
import { cn } from "@/lib/utils";
import type { KitchenTicket } from "@/server/services/kitchen";

const COLUMNS = [
  {
    status: "SENT",
    title: "Yeni",
    hint: "Gelen siparişler",
    tone: "bg-[#fff4df] text-[#a1600e]",
  },
  {
    status: "PREPARING",
    title: "Hazırlanıyor",
    hint: "Ocakta",
    tone: "bg-[#e8f0ff] text-[#2c56b8]",
  },
  {
    status: "READY",
    title: "Hazır",
    hint: "Garson alacak",
    tone: "bg-[#e5f6ec] text-[#1f7a46]",
  },
] as const;

/**
 * Mutfak ekranı: fişler üç sütunda (Yeni / Hazırlanıyor / Hazır), en eski üstte.
 * Yeni sipariş gelince ses çalar (ilk dokunuştan sonra; tarayıcı kuralı). Uzun bekleyen fiş
 * sarı (10 dk), sonra kırmızı (20 dk) olur. Hazır denen fiş garson ekranına düşer.
 * Fiş düğmelerle ya da sürüklenerek sütunlar arasında taşınır (fare, dokunmatikte basılı tut, klavye).
 * Taşıma anında ekranda görünür; sunucu reddederse fiş eski yerine döner.
 */
export function KitchenBoard({ tickets }: { tickets: KitchenTicket[] }) {
  useEffect(() => {
    const unlock = () => unlockAudio();
    window.addEventListener("pointerdown", unlock, { once: true });
    return () => window.removeEventListener("pointerdown", unlock);
  }, []);
  useLiveEvent((e) => {
    if (e.t === "order.created") playChime();
  });
  const [mobileCol, setMobileCol] =
    useState<(typeof COLUMNS)[number]["status"]>("SENT");
  const [shown, applyMove] = useOptimistic(
    tickets,
    (cur, m: { id: string; to: KitchenTicket["status"] }) =>
      cur.map((t) => (t.id === m.id ? { ...t, status: m.to } : t)),
  );
  const [, startTransition] = useTransition();
  const [dragging, setDragging] = useState<KitchenTicket | null>(null);
  const dndId = useId();
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 200, tolerance: 8 },
    }),
    useSensor(KeyboardSensor),
  );

  const move = (t: KitchenTicket, to: KitchenTicket["status"]) => {
    if (t.status === to) return;
    startTransition(async () => {
      applyMove({ id: t.id, to });
      try {
        const res = await setKitchenStatusAction({
          orderId: t.id,
          from: t.status,
          to,
        });
        if (!res.ok) toast.error(res.error);
      } catch {
        toast.error(
          "Sunucuya ulaşılamadı. Bağlantınızı kontrol edip tekrar deneyin.",
        );
      }
    });
  };

  const onDragStart = ({ active }: DragStartEvent) =>
    setDragging(shown.find((t) => t.id === active.id) ?? null);
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    setDragging(null);
    const t = shown.find((x) => x.id === active.id);
    if (t && over) move(t, over.id as KitchenTicket["status"]);
  };

  return (
    <div className="flex flex-1 flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <h1 className="flex items-center gap-2 font-heading text-[26px] leading-tight font-bold tracking-[-0.03em]">
          <ChefHat className="size-6 text-iris" aria-hidden />
          Mutfak
        </h1>
        <p className="hidden text-[13px] text-muted-foreground sm:block">
          Fişe dokunarak ilerletin. Hazır olanı garson görür.
        </p>
      </div>

      {/* Telefonda tek sütun: sekmelerle geçilir */}
      <div
        className="grid grid-cols-3 gap-1 rounded-[10px] bg-muted p-1 lg:hidden"
        role="tablist"
      >
        {COLUMNS.map((c) => {
          const n = tickets.filter((t) => t.status === c.status).length;
          return (
            <button
              key={c.status}
              type="button"
              role="tab"
              aria-selected={mobileCol === c.status}
              onClick={() => setMobileCol(c.status)}
              className={cn(
                "flex min-h-10 items-center justify-center gap-1.5 rounded-[7px] text-[13px] font-semibold",
                mobileCol === c.status
                  ? "bg-background shadow-sm"
                  : "text-muted-foreground",
              )}
            >
              {c.title}
              <span className="rounded-full bg-foreground/10 px-1.5 text-[11px] tabular-nums">
                {n}
              </span>
            </button>
          );
        })}
      </div>

      <DndContext
        id={dndId}
        sensors={sensors}
        collisionDetection={columnCollision}
        onDragStart={onDragStart}
        onDragEnd={onDragEnd}
        onDragCancel={() => setDragging(null)}
        accessibility={{
          screenReaderInstructions: {
            draggable:
              "Fişi taşımak için boşluk tuşuna basın, ok tuşlarıyla sütun seçip yeniden boşluğa basın.",
          },
        }}
      >
        <div className="grid flex-1 gap-4 lg:grid-cols-3">
          {COLUMNS.map((c) => {
            const list = shown.filter((t) => t.status === c.status);
            return (
              <Column
                key={c.status}
                status={c.status}
                hidden={mobileCol !== c.status}
              >
                <header className="flex items-center justify-between px-1">
                  <h2
                    id={`col-${c.status}`}
                    className="flex items-center gap-2 font-heading text-[17px] font-bold"
                  >
                    {c.title}
                    <span
                      className={cn(
                        "rounded-full px-2 py-0.5 text-[12px] tabular-nums",
                        c.tone,
                      )}
                    >
                      {list.length}
                    </span>
                  </h2>
                  <span className="text-[12px] text-muted-foreground">
                    {c.hint}
                  </span>
                </header>
                {list.length === 0 ? (
                  <p className="rounded-[10px] border border-dashed px-4 py-10 text-center text-[13px] text-muted-foreground">
                    {c.status === "SENT"
                      ? "Yeni sipariş yok"
                      : c.status === "PREPARING"
                        ? "Hazırlanan fiş yok"
                        : "Bekleyen hazır fiş yok"}
                  </p>
                ) : (
                  <ul className="flex flex-col gap-3">
                    {list.map((t) => (
                      <DraggableTicket
                        key={t.id}
                        ticket={t}
                        onMove={(to) => move(t, to)}
                      />
                    ))}
                  </ul>
                )}
              </Column>
            );
          })}
        </div>
        <DragOverlay dropAnimation={null}>
          {dragging && (
            <ul className="rotate-[1.5deg] cursor-grabbing shadow-2xl">
              <Ticket ticket={dragging} onMove={() => {}} />
            </ul>
          )}
        </DragOverlay>
      </DndContext>
    </div>
  );
}

/** Önce imlecin altındaki sütun; dokunmatikte/klavyede kesişim. */
const columnCollision: CollisionDetection = (args) => {
  const hits = pointerWithin(args);
  return hits.length ? hits : rectIntersection(args);
};

function Column({
  status,
  hidden,
  children,
}: {
  status: KitchenTicket["status"];
  hidden: boolean;
  children: React.ReactNode;
}) {
  const { setNodeRef, isOver, active } = useDroppable({ id: status });
  const from = active?.data.current?.status as
    KitchenTicket["status"] | undefined;
  const target = isOver && from !== undefined && from !== status;
  return (
    <section
      ref={setNodeRef}
      aria-labelledby={`col-${status}`}
      className={cn(
        "flex min-w-0 flex-col gap-3 rounded-[14px] bg-muted/60 p-3 transition-colors",
        active &&
          from !== status &&
          "outline-2 outline-offset-2 outline-dashed outline-foreground/15",
        target && "bg-iris/10 outline-iris",
        hidden && "max-lg:hidden",
      )}
    >
      {children}
    </section>
  );
}

function DraggableTicket({
  ticket,
  onMove,
}: {
  ticket: KitchenTicket;
  onMove: (to: KitchenTicket["status"]) => void;
}) {
  const { setNodeRef, attributes, listeners, isDragging } = useDraggable({
    id: ticket.id,
    data: { status: ticket.status },
  });
  return (
    <Ticket
      ticket={ticket}
      onMove={onMove}
      dragRef={setNodeRef}
      dragProps={{ ...attributes, ...listeners }}
      className={cn(isDragging && "opacity-30")}
    />
  );
}

function useMinutesSince(since: Date) {
  const [min, setMin] = useState(0);
  useEffect(() => {
    const tick = () =>
      setMin(Math.floor((Date.now() - new Date(since).getTime()) / 60_000));
    tick();
    const id = setInterval(tick, 30_000);
    return () => clearInterval(id);
  }, [since]);
  return min;
}

function Ticket({
  ticket: t,
  onMove: move,
  dragRef,
  dragProps,
  className,
}: {
  ticket: KitchenTicket;
  onMove: (to: KitchenTicket["status"]) => void;
  dragRef?: (el: HTMLElement | null) => void;
  dragProps?: React.HTMLAttributes<HTMLElement>;
  className?: string;
}) {
  const waited = useMinutesSince(t.createdAt);
  const late =
    t.status !== "READY" && waited >= 20
      ? "late"
      : t.status !== "READY" && waited >= 10
        ? "slow"
        : null;

  return (
    <li
      ref={dragRef}
      className={cn(
        "flex flex-col overflow-hidden rounded-[12px] border bg-card shadow-sm",
        late === "late" && "border-[#e0564f] ring-2 ring-[#e0564f]/25",
        late === "slow" && "border-[#e6a33a]",
        className,
      )}
    >
      {/* Başlık sürükleme tutamacı: düğmelere basınca sürükleme başlamaz */}
      <div
        {...dragProps}
        aria-label={`Masa ${t.table.name} fişini taşı`}
        className="flex cursor-grab touch-none items-center justify-between gap-2 border-b px-3.5 py-2.5 select-none active:cursor-grabbing"
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <GripVertical
            className="-ml-1.5 size-4 shrink-0 text-muted-foreground/60"
            aria-hidden
          />
          <span className="grid h-10 min-w-10 place-items-center rounded-[9px] bg-[#1d1d1f] px-2 font-heading text-[18px] font-bold text-white">
            {t.table.name}
          </span>
          <span className="min-w-0 leading-tight">
            <span className="block truncate text-[13px] font-semibold">
              Masa {t.table.name}
            </span>
            <span className="flex items-center gap-1 truncate text-[11px] text-muted-foreground">
              {t.source === "CUSTOMER_QR" && (
                <>
                  <QrCode className="size-3" aria-hidden />
                  QR ·
                </>
              )}
              {t.table.section}
            </span>
          </span>
        </div>
        <span
          className={cn(
            "flex shrink-0 items-center gap-1 rounded-full px-2 py-1 text-[12px] font-semibold tabular-nums",
            late === "late"
              ? "bg-[#fde8e7] text-[#b3261e]"
              : late === "slow"
                ? "bg-[#fff4df] text-[#a1600e]"
                : "bg-muted",
          )}
        >
          {late ? (
            <Flame className="size-3.5" aria-hidden />
          ) : (
            <Clock className="size-3.5" aria-hidden />
          )}
          <Elapsed since={t.createdAt} />
        </span>
      </div>

      <ul className="flex flex-col gap-1 px-3.5 py-3">
        {t.items.map((i) => {
          const left = i.quantity - i.voided;
          return (
            <li
              key={i.id}
              className={cn(
                "flex gap-2.5 text-[16px] leading-snug",
                left === 0 && "text-muted-foreground line-through",
              )}
            >
              <span className="w-8 shrink-0 font-heading font-bold tabular-nums">
                {left}×
              </span>
              <span className="min-w-0 font-medium">
                {i.name}
                {i.voided > 0 && left > 0 && (
                  <span className="ml-1.5 text-[12px] font-normal text-[#b3261e]">
                    ({i.voided} iptal)
                  </span>
                )}
                {i.note && (
                  <span className="mt-0.5 block rounded-[5px] bg-[#fff4df] px-1.5 py-0.5 text-[13px] font-semibold text-[#8a4f08]">
                    {i.note}
                  </span>
                )}
              </span>
            </li>
          );
        })}
        {t.note && (
          <li className="mt-1.5 rounded-[6px] bg-muted px-2 py-1.5 text-[13px]">
            “{t.note}”
          </li>
        )}
      </ul>

      <div className="flex gap-2 border-t p-2.5">
        {t.status === "SENT" && (
          <>
            <Button
              size="lg"
              className="flex-[1.6]"
              onClick={() => move("PREPARING")}
            >
              <Flame />
              Hazırla
            </Button>
            <Button
              size="lg"
              variant="outline"
              className="flex-1"
              onClick={() => move("READY")}
            >
              <Check />
              Hazır
            </Button>
          </>
        )}
        {t.status === "PREPARING" && (
          <>
            <Button
              size="lg"
              variant="ghost"
              onClick={() => move("SENT")}
              aria-label="Geri al: Yeni"
              title="Geri al"
            >
              <RotateCcw />
            </Button>
            <Button
              size="lg"
              className="flex-1 bg-[#1f9254] text-white hover:bg-[#1a7d48]"
              onClick={() => move("READY")}
            >
              <Check />
              Hazır
            </Button>
          </>
        )}
        {t.status === "READY" && (
          <>
            <Button
              size="lg"
              variant="ghost"
              onClick={() => move("PREPARING")}
              aria-label="Geri al: Hazırlanıyor"
              title="Geri al"
            >
              <RotateCcw />
            </Button>
            <p className="flex flex-1 items-center gap-1.5 text-[13px] text-muted-foreground">
              Garson bekleniyor
              {t.readyAt && (
                <>
                  · <Elapsed since={t.readyAt} />
                </>
              )}
            </p>
          </>
        )}
      </div>
    </li>
  );
}
