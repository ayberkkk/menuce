"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Field } from "@/components/app/field";
import { useServerAction } from "@/hooks/use-server-action";
import { MIN_PASSWORD_LENGTH } from "@/lib/password-policy";
import { resetStaffPasswordAction, setStaffActiveAction } from "@/features/staff/actions";

export function StaffAccount({ userId, isActive, isSelf }: { userId: string; isActive: boolean; isSelf: boolean }) {
  const { pending, run } = useServerAction();
  const [password, setPassword] = useState("");
  return (
    <Card>
      <CardHeader>
        <CardTitle>Hesap işlemleri</CardTitle>
        <CardDescription>Pasife alma ve şifre sıfırlama, personelin açık oturumlarını hemen kapatır.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-6">
        <label className="flex items-center justify-between gap-3">
          <span className="font-medium">{isActive ? "Hesap aktif" : "Hesap pasif (giriş yapamaz)"}</span>
          <Switch
            checked={isActive}
            disabled={pending || isSelf}
            onCheckedChange={(v) =>
              run(() => setStaffActiveAction(userId, v), { success: v ? "Hesap aktif edildi" : "Hesap pasife alındı" })
            }
          />
        </label>
        <form
          className="flex flex-wrap items-end gap-2 border-t pt-6"
          onSubmit={(e) => {
            e.preventDefault();
            run(() => resetStaffPasswordAction(userId, password), {
              success: "Şifre değiştirildi",
              onSuccess: () => setPassword(""),
            });
          }}
        >
          <Field label="Yeni şifre" htmlFor="new-pw" hint={`En az ${MIN_PASSWORD_LENGTH} karakter`} className="min-w-56 flex-1">
            <Input
              id="new-pw"
              type="text"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="new-password"
              minLength={MIN_PASSWORD_LENGTH}
              required
            />
          </Field>
          <Button type="submit" variant="outline" size="lg" disabled={pending}>
            Şifreyi sıfırla
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
