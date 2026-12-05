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
import { slugify } from "@/lib/slug";
import { cn } from "@/lib/utils";
import { createBranchAction } from "@/features/branch/actions";

export function NewBranchDialog({ menus }: { menus: { id: string; name: string }[] }) {
  const router = useRouter();
  const { pending, run } = useServerAction();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [address, setAddress] = useState("");
  const [menuMode, setMenuMode] = useState<"shared" | "copy">("shared");
  const [menuId, setMenuId] = useState(menus[0]?.id ?? "");
  const [errors, setErrors] = useState<Record<string, string>>({});

  return (
    <>
      <Button size="lg" onClick={() => setOpen(true)} disabled={menus.length === 0}>
        <Plus />
        Yeni şube
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Yeni şube</DialogTitle>
          </DialogHeader>
          <form
            className="flex flex-col gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              run(() => createBranchAction({ name, slug, address, menuMode, menuId }), {
                success: "Şube oluşturuldu",
                onSuccess: ({ id }) => router.push(`/panel/subeler/${id}/masalar`),
                onError: (r) => setErrors(r.fieldErrors ?? {}),
              });
            }}
          >
            <Field label="Şube adı" htmlFor="br-name" error={errors.name}>
              <Input
                id="br-name"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (!slugTouched) setSlug(slugify(e.target.value));
                }}
                maxLength={80}
                required
              />
            </Field>
            <Field
              label="Kısa ad (QR menü adresinde)"
              htmlFor="br-slug"
              error={errors.slug}
              hint={slug ? `/m/…/${slug}` : "Küçük harf, rakam ve tire"}
            >
              <Input
                id="br-slug"
                value={slug}
                onChange={(e) => (setSlugTouched(true), setSlug(e.target.value))}
                maxLength={60}
                required
              />
            </Field>
            <Field label="Adres" htmlFor="br-address" error={errors.address}>
              <Input id="br-address" value={address} onChange={(e) => setAddress(e.target.value)} maxLength={300} />
            </Field>
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-1 text-sm font-medium">Menü</legend>
              {(
                [
                  ["shared", "Mevcut menüyü kullan", "Menüdeki değişiklikler bu menüyü kullanan tüm şubelere yansır."],
                  ["copy", "Bu şubeye özel menü oluştur", "Seçilen menü kopyalanır; bu şubenin menüsü ayrı düzenlenir."],
                ] as const
              ).map(([value, label, desc]) => (
                <label
                  key={value}
                  className={cn(
                    "flex cursor-pointer gap-3 rounded-lg border p-3",
                    menuMode === value && "border-primary bg-primary/5",
                  )}
                >
                  <input
                    type="radio"
                    name="menuMode"
                    value={value}
                    checked={menuMode === value}
                    onChange={() => setMenuMode(value)}
                    className="mt-1 accent-primary"
                  />
                  <span>
                    <span className="block text-sm font-medium">{label}</span>
                    <span className="block text-sm text-muted-foreground">{desc}</span>
                  </span>
                </label>
              ))}
              <NativeSelect value={menuId} onChange={(e) => setMenuId(e.target.value)} aria-label="Menü seç">
                {menus.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </NativeSelect>
            </fieldset>
            <DialogFooter>
              <Button type="submit" disabled={pending}>
                {pending ? "Oluşturuluyor…" : "Şubeyi oluştur"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
