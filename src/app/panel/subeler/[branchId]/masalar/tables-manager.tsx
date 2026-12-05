"use client";

import { useOptimistic, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ListPlus, Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { ConfirmAction } from "@/components/app/confirm-action";
import { Field } from "@/components/app/field";
import { EmptyState, MonoLabel, StatusBadge } from "@/components/app/page-header";
import { DragHandle, SortableList } from "@/components/app/sortable";
import { useServerAction } from "@/hooks/use-server-action";
import { SUGGESTED_SECTIONS } from "@/lib/schemas";
import { cn } from "@/lib/utils";
import {
  createTableAction,
  createTablesBulkAction,
  deleteTableAction,
  reorderTablesAction,
  updateTableAction,
} from "@/features/tables/actions";

interface TableRow {
  id: string;
  name: string;
  section: string;
  isActive: boolean;
  hasOpenCheck: boolean;
}

export function TablesManager({ branchId, tables }: { branchId: string; tables: TableRow[] }) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [ordered, setOrder] = useOptimistic(tables, (cur: TableRow[], ids: string[]) => {
    const byId = new Map(cur.map((t) => [t.id, t]));
    return ids.map((id) => byId.get(id)!).filter(Boolean);
  });
  const [editing, setEditing] = useState<TableRow | null>(null);
  const [bulkOpen, setBulkOpen] = useState(false);
  const sections = [...new Set([...SUGGESTED_SECTIONS, ...tables.map((t) => t.section)])];

  function reorder(ids: string[]) {
    startTransition(async () => {
      setOrder(ids);
      const res = await reorderTablesAction(branchId, ids);
      if (!res.ok) {
        toast.error(res.error);
        router.refresh();
      }
    });
  }

  const active = tables.filter((t) => t.isActive);
  const bySection = sections
    .map((sec) => ({ sec, n: active.filter((t) => t.section === sec).length }))
    .filter((x) => x.n > 0);

  return (
    <div className="flex flex-col gap-4">
      <section className="rounded-[10px] border bg-card p-[18px]">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-heading text-sm font-bold">Masa ekle</h2>
          <p className="text-[11px] text-muted-foreground">
            {active.length} aktif masa
            {bySection.length > 0 && ` · ${bySection.map((x) => `${x.sec} ${x.n}`).join(" · ")}`}
          </p>
        </div>
        <AddTable branchId={branchId} sections={sections} onBulk={() => setBulkOpen(true)} />
      </section>
      {ordered.length === 0 ? (
        <EmptyState>Bu şubede henüz masa yok.</EmptyState>
      ) : (
        <div className="overflow-hidden rounded-[10px] border bg-card">
          <div className="flex items-center gap-2 border-b border-[#eef0f3] bg-[#fafbfc] py-2.5 pr-3 pl-11">
            <MonoLabel className="flex-1">MASA · SÜRÜKLEYEREK SIRALAYIN</MonoLabel>
            <MonoLabel className="w-[150px] text-right">AKTİF · DÜZENLE · SİL</MonoLabel>
          </div>
          <div className="divide-y divide-[#f1f2f5]">
            <SortableList items={ordered} onReorder={reorder}>
              {(t) => <Row branchId={branchId} table={t} onEdit={() => setEditing(t)} />}
            </SortableList>
          </div>
        </div>
      )}
      <datalist id="sections">
        {sections.map((s) => (
          <option key={s} value={s} />
        ))}
      </datalist>
      <EditDialog branchId={branchId} table={editing} onClose={() => setEditing(null)} />
      <BulkDialog branchId={branchId} open={bulkOpen} onOpenChange={setBulkOpen} />
    </div>
  );
}

function Row({ branchId, table, onEdit }: { branchId: string; table: TableRow; onEdit: () => void }) {
  const { pending, run } = useServerAction();
  return (
    <div className={cn("flex items-center gap-2 bg-card px-2 py-1.5", !table.isActive && "bg-[#fafbfc]")}>
      <DragHandle label={`${table.name} masasını sırala`} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className={cn("min-w-10 font-heading text-[17px] font-bold tracking-[-0.02em]", !table.isActive && "text-muted-foreground")}>
            {table.name}
          </span>
          <span className="rounded-[5px] border border-[#e4e6eb] px-1.5 py-0.5 text-[11px] text-[#59606b]">{table.section}</span>
          {table.hasOpenCheck && <StatusBadge tone="info">Açık hesap</StatusBadge>}
          {!table.isActive && <StatusBadge>Pasif</StatusBadge>}
        </div>
      </div>
      <Switch
        checked={table.isActive}
        disabled={pending || table.hasOpenCheck}
        aria-label={table.isActive ? "Masayı pasife al" : "Masayı aktif et"}
        onCheckedChange={(v) => run(() => updateTableAction(branchId, table.id, { isActive: v }))}
      />
      <Button variant="ghost" size="icon-lg" aria-label="Düzenle" onClick={onEdit}>
        <Pencil />
      </Button>
      <ConfirmAction
        title={`${table.name} masası silinsin mi?`}
        description="Geçmişte hesap açılmış masalar silinmez, pasife alınır."
        confirmLabel="Sil"
        destructive
        pending={pending}
        onConfirm={() =>
          run(() => deleteTableAction(branchId, table.id), {
            onSuccess: (r) => toast.success(r === "deleted" ? "Masa silindi" : "Masanın geçmişi olduğu için pasife alındı"),
          })
        }
        trigger={(open) => (
          <Button variant="ghost" size="icon-lg" aria-label="Sil" onClick={open} disabled={table.hasOpenCheck}>
            <Trash2 />
          </Button>
        )}
      />
    </div>
  );
}

function AddTable({ branchId, sections, onBulk }: { branchId: string; sections: string[]; onBulk: () => void }) {
  const { pending, run } = useServerAction();
  const [name, setName] = useState("");
  const [section, setSection] = useState(sections[0] ?? "Salon");
  return (
    <form
      className="flex flex-wrap items-end gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => createTableAction({ branchId, name, section }), { success: "Masa eklendi", onSuccess: () => setName("") });
      }}
    >
      <Field label="Masa adı / no" htmlFor="t-name" className="w-32">
        <Input id="t-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={20} required />
      </Field>
      <Field label="Bölüm" htmlFor="t-section" className="w-40">
        <Input id="t-section" list="sections" value={section} onChange={(e) => setSection(e.target.value)} maxLength={40} required />
      </Field>
      <Button type="submit" size="lg" disabled={pending}>
        <Plus />
        Ekle
      </Button>
      <Button type="button" variant="outline" size="lg" onClick={onBulk}>
        <ListPlus />
        Toplu ekle
      </Button>
    </form>
  );
}

function EditDialog({ branchId, table, onClose }: { branchId: string; table: TableRow | null; onClose: () => void }) {
  return (
    <Dialog open={table !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Masayı düzenle</DialogTitle>
        </DialogHeader>
        {table && <EditForm key={table.id} branchId={branchId} table={table} onClose={onClose} />}
      </DialogContent>
    </Dialog>
  );
}

function EditForm({ branchId, table, onClose }: { branchId: string; table: TableRow; onClose: () => void }) {
  const { pending, run } = useServerAction();
  const [name, setName] = useState(table.name);
  const [section, setSection] = useState(table.section);
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => updateTableAction(branchId, table.id, { name, section }), { success: "Kaydedildi", onSuccess: onClose });
      }}
    >
      <Field label="Masa adı / no" htmlFor="e-name">
        <Input id="e-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={20} required />
      </Field>
      <Field label="Bölüm" htmlFor="e-section">
        <Input id="e-section" list="sections" value={section} onChange={(e) => setSection(e.target.value)} maxLength={40} required />
      </Field>
      <DialogFooter>
        <Button type="submit" disabled={pending}>
          Kaydet
        </Button>
      </DialogFooter>
    </form>
  );
}

function BulkDialog({
  branchId,
  open,
  onOpenChange,
}: {
  branchId: string;
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const { pending, run } = useServerAction();
  const [prefix, setPrefix] = useState("");
  const [from, setFrom] = useState("1");
  const [to, setTo] = useState("10");
  const [section, setSection] = useState("Salon");
  const [errors, setErrors] = useState<Record<string, string>>({});
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Toplu masa ekle</DialogTitle>
        </DialogHeader>
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            setErrors({});
            run(
              () =>
                createTablesBulkAction({ branchId, prefix, from: Number(from), to: Number(to), section }),
              {
                onSuccess: (r) => {
                  toast.success(
                    `${r.created} masa eklendi${r.skipped ? `, ${r.skipped} masa zaten vardı` : ""}`,
                  );
                  onOpenChange(false);
                },
                onError: (r) => setErrors(r.fieldErrors ?? {}),
              },
            );
          }}
        >
          <div className="grid grid-cols-3 gap-3">
            <Field label="Ön ek" htmlFor="bk-prefix" hint="ör. B → B1, B2">
              <Input id="bk-prefix" value={prefix} onChange={(e) => setPrefix(e.target.value)} maxLength={10} />
            </Field>
            <Field label="Başlangıç" htmlFor="bk-from" error={errors.from}>
              <Input id="bk-from" type="number" min={1} max={999} value={from} onChange={(e) => setFrom(e.target.value)} required />
            </Field>
            <Field label="Bitiş" htmlFor="bk-to" error={errors.to}>
              <Input id="bk-to" type="number" min={1} max={999} value={to} onChange={(e) => setTo(e.target.value)} required />
            </Field>
          </div>
          <Field label="Bölüm" htmlFor="bk-section">
            <Input id="bk-section" list="sections" value={section} onChange={(e) => setSection(e.target.value)} maxLength={40} required />
          </Field>
          <p className="text-sm text-muted-foreground">
            Eklenecek: {prefix}
            {from} … {prefix}
            {to}. Var olan masalar atlanır.
          </p>
          <DialogFooter>
            <Button type="submit" disabled={pending}>
              Ekle
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
