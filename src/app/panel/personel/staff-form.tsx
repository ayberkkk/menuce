"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Field } from "@/components/app/field";
import { useServerAction } from "@/hooks/use-server-action";
import { MIN_PASSWORD_LENGTH } from "@/lib/password-policy";
import { createStaffAction, updateStaffAction } from "@/features/staff/actions";

interface Assignment {
  branchId: string;
  waiter: boolean;
  cashier: boolean;
  kitchen: boolean;
  canVoidAndDiscount: boolean;
}

export interface StaffFormValue {
  id?: string;
  name: string;
  email: string;
  isAdmin: boolean;
  assignments: Assignment[];
}

export function StaffForm({
  branches,
  initial,
  isSelf,
}: {
  branches: { id: string; name: string; isActive: boolean }[];
  initial?: StaffFormValue;
  isSelf?: boolean;
}) {
  const router = useRouter();
  const { pending, run } = useServerAction();
  const [name, setName] = useState(initial?.name ?? "");
  const [email, setEmail] = useState(initial?.email ?? "");
  const [password, setPassword] = useState("");
  const [isAdmin, setIsAdmin] = useState(initial?.isAdmin ?? false);
  const [assignments, setAssignments] = useState<Record<string, Assignment>>(() =>
    Object.fromEntries(
      branches.map((b) => [
        b.id,
        initial?.assignments.find((a) => a.branchId === b.id) ?? {
          branchId: b.id,
          waiter: false,
          cashier: false,
          kitchen: false,
          canVoidAndDiscount: false,
        },
      ]),
    ),
  );
  const [errors, setErrors] = useState<Record<string, string>>({});

  function patch(branchId: string, change: Partial<Assignment>) {
    setAssignments((cur) => {
      const next = { ...cur[branchId], ...change };
      if (!next.cashier) next.canVoidAndDiscount = false;
      return { ...cur, [branchId]: next };
    });
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setErrors({});
    const list = Object.values(assignments).filter((a) => a.waiter || a.cashier || a.kitchen);
    const data = { name, email, isAdmin, assignments: list };
    if (initial?.id) {
      run(() => updateStaffAction(initial.id!, data), {
        success: "Kaydedildi",
        onError: (r) => setErrors(r.fieldErrors ?? {}),
      });
    } else {
      run(() => createStaffAction({ ...data, password }), {
        success: "Personel eklendi",
        onSuccess: () => router.push("/panel/personel"),
        onError: (r) => setErrors(r.fieldErrors ?? {}),
      });
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-6">
      <Card>
        <CardHeader>
          <CardTitle>Hesap</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <Field label="Ad soyad" htmlFor="s-name" error={errors.name}>
            <Input id="s-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} required />
          </Field>
          <Field label="E-posta (giriş adı)" htmlFor="s-email" error={errors.email}>
            <Input
              id="s-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="off"
              required
            />
          </Field>
          {!initial?.id && (
            <Field
              label="Geçici şifre"
              htmlFor="s-password"
              error={errors.password}
              hint={`En az ${MIN_PASSWORD_LENGTH} karakter. Personele iletin.`}
            >
              <Input
                id="s-password"
                type="text"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="new-password"
                minLength={MIN_PASSWORD_LENGTH}
                required
              />
            </Field>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Görevler</CardTitle>
          <CardDescription>
            Yönetici tüm şubeleri yönetir. Garson, kasa ve mutfak yalnızca atandıkları şubede çalışır; bir kişi aynı
            şubede birden fazla görev alabilir.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <label className="flex items-center justify-between gap-3 rounded-lg border p-3">
            <span>
              <span className="block font-medium">Restoran yöneticisi</span>
              <span className="block text-sm text-muted-foreground">
                Menü, şube, personel ve raporlara erişir; iptal/indirim yapabilir.
              </span>
            </span>
            <Switch checked={isAdmin} onCheckedChange={setIsAdmin} disabled={isSelf && initial?.isAdmin} />
          </label>
          <div className="divide-y rounded-lg border">
            {branches.map((b) => {
              const a = assignments[b.id];
              return (
                <div key={b.id} className="flex flex-wrap items-center gap-x-6 gap-y-2 p-3">
                  <span className="min-w-32 flex-1 font-medium">
                    {b.name}
                    {!b.isActive && <span className="ml-1 text-sm text-muted-foreground">(pasif)</span>}
                  </span>
                  <label className="flex min-h-10 items-center gap-2">
                    <Checkbox checked={a.waiter} onCheckedChange={(v) => patch(b.id, { waiter: !!v })} />
                    Garson
                  </label>
                  <label className="flex min-h-10 items-center gap-2">
                    <Checkbox checked={a.cashier} onCheckedChange={(v) => patch(b.id, { cashier: !!v })} />
                    Kasa
                  </label>
                  <label className="flex min-h-10 items-center gap-2">
                    <Checkbox checked={a.kitchen} onCheckedChange={(v) => patch(b.id, { kitchen: !!v })} />
                    Mutfak
                  </label>
                  <label className={`flex min-h-10 items-center gap-2 ${a.cashier ? "" : "opacity-40"}`}>
                    <Checkbox
                      checked={a.canVoidAndDiscount}
                      disabled={!a.cashier}
                      onCheckedChange={(v) => patch(b.id, { canVoidAndDiscount: !!v })}
                    />
                    İptal/indirim yetkisi
                  </label>
                </div>
              );
            })}
          </div>
          {errors.assignments && <p className="text-sm text-destructive">{errors.assignments}</p>}
        </CardContent>
      </Card>

      <div>
        <Button type="submit" size="lg" disabled={pending}>
          {pending ? "Kaydediliyor…" : initial?.id ? "Kaydet" : "Personeli ekle"}
        </Button>
      </div>
    </form>
  );
}
