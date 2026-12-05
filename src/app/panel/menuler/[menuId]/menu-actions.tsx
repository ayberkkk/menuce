"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { ConfirmAction } from "@/components/app/confirm-action";
import { Field } from "@/components/app/field";
import { useServerAction } from "@/hooks/use-server-action";
import { deleteMenuAction, renameMenuAction } from "@/features/menu/actions";

export function MenuActions({ menuId, name, inUse }: { menuId: string; name: string; inUse: boolean }) {
  const router = useRouter();
  const { pending, run } = useServerAction();
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState(name);

  return (
    <>
      <Button variant="outline" size="lg" onClick={() => (setValue(name), setOpen(true))}>
        <Pencil />
        Adını değiştir
      </Button>
      <ConfirmAction
        title={`"${name}" silinsin mi?`}
        description="Menüdeki tüm kategoriler ve ürünler silinir. Bu işlem geri alınamaz."
        confirmLabel="Menüyü sil"
        destructive
        pending={pending}
        onConfirm={() =>
          run(() => deleteMenuAction(menuId), { success: "Menü silindi", onSuccess: () => router.push("/panel/menuler") })
        }
        trigger={(openConfirm) => (
          <Button
            variant="destructive"
            size="lg"
            onClick={openConfirm}
            disabled={inUse}
            title={inUse ? "Şubelerde kullanılan menü silinemez" : undefined}
          >
            <Trash2 />
            Sil
          </Button>
        )}
      />
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Menü adı</DialogTitle>
          </DialogHeader>
          <form
            className="flex flex-col gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              run(() => renameMenuAction(menuId, { name: value }), { success: "Kaydedildi", onSuccess: () => setOpen(false) });
            }}
          >
            <Field label="Ad" htmlFor="menu-name">
              <Input id="menu-name" value={value} onChange={(e) => setValue(e.target.value)} maxLength={100} required />
            </Field>
            <DialogFooter>
              <Button type="submit" disabled={pending}>
                Kaydet
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
