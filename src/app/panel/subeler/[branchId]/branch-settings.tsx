"use client";

import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { ConfirmAction } from "@/components/app/confirm-action";
import { Field } from "@/components/app/field";
import { NativeSelect } from "@/components/app/native-select";
import { useServerAction } from "@/hooks/use-server-action";
import {
  assignBranchMenuAction,
  makeBranchMenuOwnAction,
  setBranchActiveAction,
  updateBranchAction,
} from "@/features/branch/actions";

interface Props {
  branch: {
    id: string;
    name: string;
    slug: string;
    address: string | null;
    isActive: boolean;
    menu: { id: string; name: string };
    sharedWith: string[];
  };
  menus: { id: string; name: string }[];
  qr: React.ReactNode;
}

export function BranchSettings({ branch, menus, qr }: Props) {
  const { pending, run } = useServerAction();
  const [name, setName] = useState(branch.name);
  const [slug, setSlug] = useState(branch.slug);
  const [address, setAddress] = useState(branch.address ?? "");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [otherMenu, setOtherMenu] = useState(branch.menu.id);
  const shared = branch.sharedWith.length > 0;

  return (
    <div className="flex flex-col gap-6">
      {qr}
      <Card>
        <CardHeader>
          <CardTitle>Menü</CardTitle>
          <CardDescription>
            Bu şube <strong className="text-foreground">{branch.menu.name}</strong> menüsünü kullanıyor
            {shared ? `; menü ${branch.sharedWith.join(", ")} ile paylaşılıyor.` : "; menü yalnızca bu şubeye ait."}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="lg" nativeButton={false} render={<Link href={`/panel/menuler/${branch.menu.id}`} />}>
              Menüyü düzenle
            </Button>
            {shared && (
              <ConfirmAction
                title="Bu şubeye özel menü oluşturulsun mu?"
                description={`"${branch.menu.name}" menüsü kopyalanır ve ${branch.name} şubesi yeni kopyaya bağlanır. Bundan sonra bu şubenin menüsündeki değişiklikler diğer şubelere yansımaz. Şubenin "tükendi/gizli" durumları korunur.`}
                confirmLabel="Özel menü oluştur"
                pending={pending}
                onConfirm={() =>
                  run(() => makeBranchMenuOwnAction(branch.id), { success: "Şubeye özel menü oluşturuldu" })
                }
                trigger={(open) => (
                  <Button size="lg" onClick={open}>
                    Bu şubeye özel yap
                  </Button>
                )}
              />
            )}
          </div>
          <div className="flex flex-wrap items-end gap-2 border-t pt-4">
            <Field label="Başka bir menüye bağla" htmlFor="other-menu" className="min-w-56 flex-1">
              <NativeSelect id="other-menu" value={otherMenu} onChange={(e) => setOtherMenu(e.target.value)}>
                {menus.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </NativeSelect>
            </Field>
            <ConfirmAction
              title="Şubenin menüsü değiştirilsin mi?"
              description="Şube seçilen menüye bağlanır. Bu şubedeki 'tükendi/gizli' işaretleri sıfırlanır."
              confirmLabel="Menüyü değiştir"
              pending={pending}
              onConfirm={() => run(() => assignBranchMenuAction(branch.id, otherMenu), { success: "Menü değiştirildi" })}
              trigger={(open) => (
                <Button variant="outline" size="lg" onClick={open} disabled={otherMenu === branch.menu.id}>
                  Bağla
                </Button>
              )}
            />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Şube bilgileri</CardTitle>
        </CardHeader>
        <CardContent>
          <form
            className="grid gap-4 sm:grid-cols-2"
            onSubmit={(e) => {
              e.preventDefault();
              setErrors({});
              run(() => updateBranchAction(branch.id, { name, slug, address }), {
                success: "Kaydedildi",
                onError: (r) => setErrors(r.fieldErrors ?? {}),
              });
            }}
          >
            <Field label="Şube adı" htmlFor="b-name" error={errors.name}>
              <Input id="b-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} required />
            </Field>
            <Field
              label="Kısa ad"
              htmlFor="b-slug"
              error={errors.slug}
              hint="Değiştirirseniz basılı QR kodlar eski adrese gider!"
            >
              <Input id="b-slug" value={slug} onChange={(e) => setSlug(e.target.value)} maxLength={60} required />
            </Field>
            <Field label="Adres" htmlFor="b-address" error={errors.address} className="sm:col-span-2">
              <Input id="b-address" value={address} onChange={(e) => setAddress(e.target.value)} maxLength={300} />
            </Field>
            <div className="sm:col-span-2">
              <Button type="submit" size="lg" disabled={pending}>
                Kaydet
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Durum</CardTitle>
          <CardDescription>Pasif şubenin personeli şube ekranlarına giremez ve QR menüsü gösterilmez.</CardDescription>
        </CardHeader>
        <CardContent>
          <label className="flex items-center justify-between gap-3">
            <span className="font-medium">{branch.isActive ? "Şube aktif" : "Şube pasif"}</span>
            <Switch
              checked={branch.isActive}
              disabled={pending}
              onCheckedChange={(v) =>
                run(() => setBranchActiveAction(branch.id, v), { success: v ? "Şube aktif" : "Şube pasife alındı" })
              }
            />
          </label>
        </CardContent>
      </Card>

    </div>
  );
}
