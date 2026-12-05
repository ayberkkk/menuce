"use client";

import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { ConfirmAction } from "@/components/app/confirm-action";
import { Panel, StatusBadge } from "@/components/app/page-header";
import { Field } from "@/components/app/field";
import { NativeSelect } from "@/components/app/native-select";
import { useServerAction } from "@/hooks/use-server-action";
import {
  assignBranchMenuAction,
  makeBranchMenuOwnAction,
  setBranchActiveAction,
  setBranchQrOrderingAction,
  updateBranchAction,
  updateBranchInfoAction,
} from "@/features/branch/actions";
import { Textarea } from "@/components/ui/textarea";

interface Props {
  branch: {
    id: string;
    name: string;
    slug: string;
    address: string | null;
    isActive: boolean;
    qrOrdering: boolean;
    info: { phone: string; openingHours: string; wifiName: string; wifiPassword: string };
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
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
      <div className="flex min-w-0 flex-col gap-4">
        {qr}
        <Panel
          title="Menü"
          description={shared ? `${branch.sharedWith.join(", ")} ile ortak kullanılıyor` : "Yalnızca bu şubeye ait"}
          actions={<StatusBadge tone={shared ? "info" : "neutral"}>{shared ? "Ortak menü" : "Şubeye özel"}</StatusBadge>}
          bodyClassName="flex flex-col gap-4 p-[18px]"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-[8px] bg-[#fafbfc] px-3.5 py-3">
            <div className="min-w-0">
              <span className="block text-[11px] text-muted-foreground">Kullanılan menü</span>
              <strong className="block truncate font-heading text-[15px] font-bold">{branch.menu.name}</strong>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" nativeButton={false} render={<Link href={`/panel/menuler/${branch.menu.id}`} />}>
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
                  trigger={(open) => <Button onClick={open}>Bu şubeye özel yap</Button>}
                />
              )}
            </div>
          </div>
          <div className="flex flex-wrap items-end gap-2">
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
        </Panel>
      </div>

      <div className="flex min-w-0 flex-col gap-4">
        <Panel title="Şube bilgileri" bodyClassName="p-[18px]">
          <form
            className="grid gap-4"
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
              label="Kısa ad (QR adresinde)"
              htmlFor="b-slug"
              error={errors.slug}
              hint="Değiştirirseniz basılı QR kodlar eski adrese gider!"
            >
              <Input id="b-slug" value={slug} onChange={(e) => setSlug(e.target.value)} maxLength={60} required className="font-mono" />
            </Field>
            <Field label="Adres" htmlFor="b-address" error={errors.address}>
              <Input id="b-address" value={address} onChange={(e) => setAddress(e.target.value)} maxLength={300} />
            </Field>
            <div>
              <Button type="submit" size="lg" disabled={pending}>
                Kaydet
              </Button>
            </div>
          </form>
        </Panel>

        <Panel title="QR'dan sipariş" bodyClassName="p-[18px]">
          <label className="flex items-center justify-between gap-3">
            <span className="min-w-0">
              <span className="flex items-center gap-2 text-[13px] font-semibold">
                Müşteri masadan sipariş verebilsin
                <StatusBadge tone={branch.qrOrdering ? "ok" : "neutral"}>{branch.qrOrdering ? "Açık" : "Kapalı"}</StatusBadge>
              </span>
              <span className="mt-1 block text-[11px] text-muted-foreground">
                Masa kartındaki QR okutulunca sepet açılır; sipariş garson ekranına &quot;onay bekliyor&quot; olarak düşer,
                garson onaylayınca kasaya geçer. Kapalıyken QR yalnızca menüyü gösterir.
              </span>
              <Link href={`/panel/subeler/${branch.id}/masalar`} className="mt-1.5 inline-block text-[11px] font-semibold text-iris-foreground hover:underline">
                Masaların QR kodları →
              </Link>
            </span>
            <Switch
              checked={branch.qrOrdering}
              disabled={pending}
              onCheckedChange={(v) =>
                run(() => setBranchQrOrderingAction(branch.id, v), { success: v ? "QR'dan sipariş açıldı" : "QR'dan sipariş kapatıldı" })
              }
            />
          </label>
        </Panel>

        <BranchInfoPanel branchId={branch.id} initial={branch.info} />

        <Panel title="Durum" bodyClassName="p-[18px]">
          <label className="flex items-center justify-between gap-3">
            <span className="min-w-0">
              <span className="flex items-center gap-2 text-[13px] font-semibold">
                {branch.isActive ? "Şube aktif" : "Şube pasif"}
                <StatusBadge tone={branch.isActive ? "ok" : "neutral"}>{branch.isActive ? "Açık" : "Kapalı"}</StatusBadge>
              </span>
              <span className="mt-1 block text-[11px] text-muted-foreground">
                Pasif şubenin personeli şube ekranlarına giremez ve QR menüsü gösterilmez.
              </span>
            </span>
            <Switch
              checked={branch.isActive}
              disabled={pending}
              onCheckedChange={(v) =>
                run(() => setBranchActiveAction(branch.id, v), { success: v ? "Şube aktif" : "Şube pasife alındı" })
              }
            />
          </label>
        </Panel>
      </div>
    </div>
  );
}

/** QR menüde, menünün üstündeki bilgi kartında gösterilir. Boş bırakılan satır görünmez. */
function BranchInfoPanel({ branchId, initial }: { branchId: string; initial: Props["branch"]["info"] }) {
  const { pending, run } = useServerAction();
  const [info, setInfo] = useState(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const set = (k: keyof typeof info) => (e: { target: { value: string } }) => setInfo((i) => ({ ...i, [k]: e.target.value }));
  return (
    <Panel title="QR menüde görünen bilgiler" description="Boş bırakılan alan menüde gösterilmez" bodyClassName="p-[18px]">
      <form
        className="grid gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          setErrors({});
          run(() => updateBranchInfoAction(branchId, info), {
            success: "Kaydedildi",
            onError: (r) => setErrors(r.fieldErrors ?? {}),
          });
        }}
      >
        <Field label="Çalışma saatleri" htmlFor="b-hours" error={errors.openingHours} hint="Her satır menüde ayrı satır olarak görünür.">
          <Textarea
            id="b-hours"
            value={info.openingHours}
            onChange={set("openingHours")}
            maxLength={200}
            rows={2}
            placeholder={"Hafta içi 10:00–23:00\nHafta sonu 09:00–00:00"}
          />
        </Field>
        <Field label="Telefon" htmlFor="b-phone" error={errors.phone}>
          <Input id="b-phone" type="tel" inputMode="tel" value={info.phone} onChange={set("phone")} maxLength={30} placeholder="0212 555 00 00" />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Wi-Fi adı" htmlFor="b-wifi" error={errors.wifiName}>
            <Input id="b-wifi" value={info.wifiName} onChange={set("wifiName")} maxLength={64} autoComplete="off" />
          </Field>
          <Field label="Wi-Fi şifresi" htmlFor="b-wifipw" error={errors.wifiPassword} hint="Misafirler menüden kopyalayabilir.">
            <Input id="b-wifipw" value={info.wifiPassword} onChange={set("wifiPassword")} maxLength={64} autoComplete="off" spellCheck={false} />
          </Field>
        </div>
        <div>
          <Button type="submit" size="lg" disabled={pending}>
            Kaydet
          </Button>
        </div>
      </form>
    </Panel>
  );
}
