"use client";

import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { ConfirmAction } from "@/components/app/confirm-action";
import { Field } from "@/components/app/field";
import { useServerAction } from "@/hooks/use-server-action";
import { MIN_PASSWORD_LENGTH } from "@/lib/password-policy";
import {
  addRestaurantAdminAction,
  resetRestaurantAdminPasswordAction,
  setRestaurantActiveAction,
} from "@/features/platform/actions";

interface Admin {
  id: string;
  name: string;
  email: string;
  isActive: boolean;
}

export function RestaurantAdminTools({
  restaurantId,
  isActive,
  admins,
}: {
  restaurantId: string;
  isActive: boolean;
  admins: Admin[];
}) {
  const { pending, run } = useServerAction();
  const [resetFor, setResetFor] = useState<Admin | null>(null);
  const [password, setPassword] = useState("");
  const [newAdmin, setNewAdmin] = useState({
    name: "",
    email: "",
    password: "",
  });

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>Durum</CardTitle>
          <CardDescription>
            Pasif restoranın tüm kullanıcılarının oturumu kapanır ve QR menüsü
            gösterilmez.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ConfirmAction
            title={
              isActive
                ? "Restoran pasife alınsın mı?"
                : "Restoran aktif edilsin mi?"
            }
            description={
              isActive
                ? "Restoranın tüm personeli ve yöneticileri hemen sistemden çıkarılır."
                : undefined
            }
            confirmLabel={isActive ? "Pasife al" : "Aktif et"}
            destructive={isActive}
            pending={pending}
            onConfirm={() =>
              run(() => setRestaurantActiveAction(restaurantId, !isActive), {
                success: isActive ? "Restoran pasife alındı" : "Restoran aktif",
              })
            }
            trigger={(open) => (
              <label className="flex items-center justify-between gap-3">
                <span className="font-medium">
                  {isActive ? "Restoran aktif" : "Restoran pasif"}
                </span>
                <Switch
                  checked={isActive}
                  onCheckedChange={open}
                  disabled={pending}
                />
              </label>
            )}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Yöneticiler</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-6">
          <div className="divide-y rounded-lg border">
            {admins.map((a) => (
              <div key={a.id} className="flex flex-wrap items-center gap-3 p-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="font-medium">{a.name}</span>
                    {!a.isActive && <Badge variant="secondary">Pasif</Badge>}
                  </div>
                  <div className="text-sm text-muted-foreground">{a.email}</div>
                </div>
                <Button
                  variant="outline"
                  onClick={() => (setPassword(""), setResetFor(a))}
                >
                  Şifre sıfırla
                </Button>
              </div>
            ))}
          </div>
          <form
            className="grid gap-3 border-t pt-6 sm:grid-cols-[1fr_1fr_1fr_auto] sm:items-end"
            onSubmit={(e) => {
              e.preventDefault();
              run(() => addRestaurantAdminAction(restaurantId, newAdmin), {
                success: "Yönetici eklendi",
                onSuccess: () =>
                  setNewAdmin({ name: "", email: "", password: "" }),
              });
            }}
          >
            <Field label="Ad soyad" htmlFor="na-name">
              <Input
                id="na-name"
                value={newAdmin.name}
                onChange={(e) =>
                  setNewAdmin((c) => ({ ...c, name: e.target.value }))
                }
                required
              />
            </Field>
            <Field label="E-posta" htmlFor="na-email">
              <Input
                id="na-email"
                type="email"
                value={newAdmin.email}
                onChange={(e) =>
                  setNewAdmin((c) => ({ ...c, email: e.target.value }))
                }
                autoComplete="off"
                required
              />
            </Field>
            <Field label="Geçici şifre" htmlFor="na-pw">
              <Input
                id="na-pw"
                type="text"
                value={newAdmin.password}
                onChange={(e) =>
                  setNewAdmin((c) => ({ ...c, password: e.target.value }))
                }
                autoComplete="new-password"
                minLength={MIN_PASSWORD_LENGTH}
                required
              />
            </Field>
            <Button type="submit" size="lg" disabled={pending}>
              Yönetici ekle
            </Button>
          </form>
        </CardContent>
      </Card>

      <Dialog
        open={resetFor !== null}
        onOpenChange={(o) => !o && setResetFor(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{resetFor?.name} için yeni şifre</DialogTitle>
          </DialogHeader>
          <form
            className="flex flex-col gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (!resetFor) return;
              run(
                () =>
                  resetRestaurantAdminPasswordAction(
                    restaurantId,
                    resetFor.id,
                    password,
                  ),
                {
                  success: "Şifre değiştirildi",
                  onSuccess: () => setResetFor(null),
                },
              );
            }}
          >
            <Field
              label="Yeni şifre"
              htmlFor="rs-pw"
              hint={`En az ${MIN_PASSWORD_LENGTH} karakter`}
            >
              <Input
                id="rs-pw"
                type="text"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="new-password"
                minLength={MIN_PASSWORD_LENGTH}
                required
              />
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
