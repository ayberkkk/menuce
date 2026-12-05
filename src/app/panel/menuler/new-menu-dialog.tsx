"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/app/field";
import { NativeSelect } from "@/components/app/native-select";
import { useServerAction } from "@/hooks/use-server-action";
import { createMenuAction } from "@/features/menu/actions";

export function NewMenuDialog({ menus }: { menus: { id: string; name: string }[] }) {
  const router = useRouter();
  const { pending, run } = useServerAction();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [copyFrom, setCopyFrom] = useState("");

  return (
    <>
      <Button size="lg" onClick={() => setOpen(true)}>
        <Plus />
        Yeni menü
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Yeni menü</DialogTitle>
          </DialogHeader>
          <form
            className="flex flex-col gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              run(() => createMenuAction({ name, copyFromMenuId: copyFrom || undefined }), {
                success: "Menü oluşturuldu",
                onSuccess: ({ id }) => router.push(`/panel/menuler/${id}`),
              });
            }}
          >
            <Field label="Menü adı" htmlFor="new-menu-name">
              <Input id="new-menu-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={100} required />
            </Field>
            <Field label="Başlangıç" htmlFor="new-menu-copy" hint="Var olan bir menüyü kopyalayarak başlayabilirsiniz.">
              <NativeSelect id="new-menu-copy" value={copyFrom} onChange={(e) => setCopyFrom(e.target.value)}>
                <option value="">Boş menü</option>
                {menus.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} menüsünün kopyası
                  </option>
                ))}
              </NativeSelect>
            </Field>
            <DialogFooter>
              <Button type="submit" disabled={pending}>
                {pending ? "Oluşturuluyor…" : "Oluştur"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
