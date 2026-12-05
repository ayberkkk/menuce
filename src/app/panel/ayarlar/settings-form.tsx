"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowRight, Palette } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/app/field";
import { Panel } from "@/components/app/page-header";
import { useServerAction } from "@/hooks/use-server-action";
import { updateRestaurantSettingsAction } from "@/features/restaurant/actions";

interface Settings {
  name: string;
  slug: string;
}

export function SettingsForm({ settings }: { settings: Settings }) {
  const { pending, run } = useServerAction();
  const [name, setName] = useState(settings.name);
  const [errors, setErrors] = useState<Record<string, string>>({});

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
      <Panel title="Genel" bodyClassName="p-[18px]">
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            setErrors({});
            run(() => updateRestaurantSettingsAction({ name }), {
              success: "Kaydedildi",
              onError: (r) => setErrors(r.fieldErrors ?? {}),
            });
          }}
        >
          <Field label="Restoran adı" htmlFor="r-name" error={errors.name}>
            <Input id="r-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} required />
          </Field>
          <Field label="Kısa ad" hint="QR menü adresinde kullanılır; değiştirmek için platform yöneticisine başvurun.">
            <Input value={settings.slug} disabled />
          </Field>
          <div>
            <Button type="submit" size="lg" disabled={pending}>
              Kaydet
            </Button>
          </div>
        </form>
      </Panel>

      <Panel title="QR menü görünümü" bodyClassName="flex flex-col gap-3 p-[18px]">
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-[10px] bg-iris-soft text-iris-foreground">
            <Palette className="size-5" aria-hidden />
          </span>
          <p className="text-sm text-muted-foreground">
            Logo, kapak görseli, renkler, tema, ürün düzeni ve karşılama yazısı ayrı bir sayfada, canlı önizlemeyle
            düzenlenir.
          </p>
        </div>
        <div>
          <Button variant="outline" nativeButton={false} render={<Link href="/panel/gorunum" />}>
            Görünümü düzenle <ArrowRight className="size-4" aria-hidden />
          </Button>
        </div>
      </Panel>
    </div>
  );
}
