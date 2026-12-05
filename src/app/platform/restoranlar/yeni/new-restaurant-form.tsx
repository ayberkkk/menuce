"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/app/field";
import { useServerAction } from "@/hooks/use-server-action";
import { MIN_PASSWORD_LENGTH } from "@/lib/password-policy";
import { slugify } from "@/lib/slug";
import { createRestaurantAction } from "@/features/platform/actions";

export function NewRestaurantForm() {
  const router = useRouter();
  const { pending, run } = useServerAction();
  const [v, setV] = useState({ name: "", slug: "", adminName: "", adminEmail: "", adminPassword: "" });
  const [slugTouched, setSlugTouched] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement>) => setV((c) => ({ ...c, [k]: e.target.value }));

  return (
    <form
      className="flex flex-col gap-6"
      onSubmit={(e) => {
        e.preventDefault();
        setErrors({});
        run(() => createRestaurantAction(v), {
          success: "Restoran oluşturuldu",
          onSuccess: ({ id }) => router.push(`/platform/restoranlar/${id}`),
          onError: (r) => setErrors(r.fieldErrors ?? {}),
        });
      }}
    >
      <Card>
        <CardHeader>
          <CardTitle>Restoran</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <Field label="Restoran adı" htmlFor="n-name" error={errors.name}>
            <Input
              id="n-name"
              value={v.name}
              onChange={(e) => {
                const name = e.target.value;
                setV((c) => ({ ...c, name, slug: slugTouched ? c.slug : slugify(name) }));
              }}
              maxLength={80}
              required
            />
          </Field>
          <Field label="Kısa ad" htmlFor="n-slug" error={errors.slug} hint={v.slug ? `/m/${v.slug}/…` : undefined}>
            <Input
              id="n-slug"
              value={v.slug}
              onChange={(e) => (setSlugTouched(true), set("slug")(e))}
              maxLength={60}
              required
            />
          </Field>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>İlk yönetici</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <Field label="Ad soyad" htmlFor="n-admin" error={errors.adminName}>
            <Input id="n-admin" value={v.adminName} onChange={set("adminName")} maxLength={80} required />
          </Field>
          <Field label="E-posta" htmlFor="n-email" error={errors.adminEmail}>
            <Input id="n-email" type="email" value={v.adminEmail} onChange={set("adminEmail")} autoComplete="off" required />
          </Field>
          <Field
            label="Geçici şifre"
            htmlFor="n-pw"
            error={errors.adminPassword}
            hint={`En az ${MIN_PASSWORD_LENGTH} karakter. Yöneticiye iletin.`}
          >
            <Input
              id="n-pw"
              type="text"
              value={v.adminPassword}
              onChange={set("adminPassword")}
              autoComplete="new-password"
              minLength={MIN_PASSWORD_LENGTH}
              required
            />
          </Field>
        </CardContent>
      </Card>
      <div>
        <Button type="submit" size="lg" disabled={pending}>
          {pending ? "Oluşturuluyor…" : "Restoranı oluştur"}
        </Button>
      </div>
    </form>
  );
}
