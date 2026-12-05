"use client";

import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical } from "lucide-react";
import { createContext, useContext, useId, useMemo } from "react";
import { cn } from "@/lib/utils";

/**
 * Dikey sürükle-bırak listesi. Fare, dokunmatik (basılı tut) ve klavye (boşluk + ok tuşları) destekler.
 * onReorder yeni id sırasını verir.
 */
export function SortableList<T extends { id: string }>({
  items,
  onReorder,
  children,
  disabled,
}: {
  items: T[];
  onReorder: (orderedIds: string[]) => void;
  children: (item: T) => React.ReactNode;
  disabled?: boolean;
}) {
  const id = useId();
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  function handleDragEnd({ active, over }: DragEndEvent) {
    if (!over || active.id === over.id) return;
    const ids = items.map((i) => i.id);
    const from = ids.indexOf(String(active.id));
    const to = ids.indexOf(String(over.id));
    if (from < 0 || to < 0) return;
    onReorder(arrayMove(ids, from, to));
  }

  return (
    <DndContext id={id} sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
      <SortableContext items={items.map((i) => i.id)} strategy={verticalListSortingStrategy} disabled={disabled}>
        {items.map((item) => (
          <SortableRow key={item.id} id={item.id}>
            {children(item)}
          </SortableRow>
        ))}
      </SortableContext>
    </DndContext>
  );
}

type SortableBits = ReturnType<typeof useSortable>;
const HandleContext = createContext<{
  attributes: SortableBits["attributes"];
  listeners: SortableBits["listeners"];
} | null>(null);

function SortableRow({ id, children }: { id: string; children: React.ReactNode }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id });
  const handle = useMemo(() => ({ attributes, listeners }), [attributes, listeners]);
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn("relative", isDragging && "z-10 opacity-80 shadow-lg")}
    >
      <HandleContext value={handle}>{children}</HandleContext>
    </div>
  );
}

/** Satır içinde sürükleme tutamacı. */
export function DragHandle({ label = "Sürükleyerek sırala" }: { label?: string }) {
  const handle = useContext(HandleContext);
  if (!handle) return null;
  return (
    <button
      type="button"
      className="flex size-10 shrink-0 cursor-grab touch-none items-center justify-center rounded-md text-muted-foreground hover:bg-muted active:cursor-grabbing"
      aria-label={label}
      {...handle.attributes}
      {...handle.listeners}
    >
      <GripVertical className="size-5" />
    </button>
  );
}
