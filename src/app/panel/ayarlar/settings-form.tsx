"use client";

import { useRef, useState } from "react";
import { ImagePlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/app/field";
import { useServerAction } from "@/hooks/use-server-action";
import { setRestaurantLogoAction, updateRestaurantSettingsAction } from "@/features/restaurant/actions";

interface Settings {
  name: string;
  slug: string;
  logoPath: string | null;
  primaryColor: string;
  accentColor: string;
}

export function SettingsForm({ settings }: { settings: Settings }) {
  const { pending, run } = useServerAction();
  const [name, setName] = useState(settings.name);
  const [primaryColor, setPrimary] = useState(settings.primaryColor);
  const [accentColor, setAccent] = useState(settings.accentColor);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const fileInput = useRef<HTMLInputElement>(null);

  function uploadLogo(file: File | null) {
    const fd = new FormData();
    if (file) fd.set("file", file);
    run(() => setRestaurantLogoAction(fd), { success: file ? "Logo yüklendi" : "Logo kaldırıldı" });
  }

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader>
          <CardTitle>Genel</CardTitle>
        </CardHeader>
        <CardContent>
          <form
            className="flex flex-col gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              setErrors({});
              run(() => updateRestaurantSettingsAction({ name, primaryColor, accentColor }), {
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
            <div className="grid gap-4 sm:grid-cols-2">
              <ColorField label="Ana renk" id="r-primary" value={primaryColor} onChange={setPrimary} error={errors.primaryColor} />
              <ColorField label="Vurgu rengi" id="r-accent" value={accentColor} onChange={setAccent} error={errors.accentColor} />
            </div>
            <div
              className="flex items-center gap-3 rounded-lg p-4 text-white"
              style={{ backgroundColor: primaryColor }}
              aria-hidden
            >
              <span className="text-lg font-semibold">{name || "Restoran"}</span>
              <span className="rounded-full px-2 py-0.5 text-sm font-medium" style={{ backgroundColor: accentColor }}>
                Şefin önerisi
              </span>
            </div>
            <div>
              <Button type="submit" size="lg" disabled={pending}>
                Kaydet
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Logo</CardTitle>
        </CardHeader>
        <CardContent className="flex items-center gap-4">
          <div className="flex size-24 items-center justify-center overflow-hidden rounded-lg border bg-muted">
            {settings.logoPath ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={`/api/uploads/${settings.logoPath}`} alt="Logo" className="size-full object-contain" />
            ) : (
              <ImagePlus className="size-6 text-muted-foreground" />
            )}
          </div>
          <input
            ref={fileInput}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/avif"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) uploadLogo(f);
              e.target.value = "";
            }}
          />
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="lg" disabled={pending} onClick={() => fileInput.current?.click()}>
              {settings.logoPath ? "Logoyu değiştir" : "Logo yükle"}
            </Button>
            {settings.logoPath && (
              <Button variant="ghost" size="lg" disabled={pending} onClick={() => uploadLogo(null)}>
                Kaldır
              </Button>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function ColorField({
  label,
  id,
  value,
  onChange,
  error,
}: {
  label: string;
  id: string;
  value: string;
  onChange: (v: string) => void;
  error?: string;
}) {
  return (
    <Field label={label} htmlFor={id} error={error}>
      <div className="flex gap-2">
        <input
          type="color"
          value={value}
          onChange={(e) => onChange(e.target.value.toUpperCase())}
          className="h-10 w-14 cursor-pointer rounded-lg border bg-background p-1"
          aria-label={`${label} seçici`}
        />
        <Input id={id} value={value} onChange={(e) => onChange(e.target.value)} maxLength={7} className="font-mono" />
      </div>
    </Field>
  );
}
