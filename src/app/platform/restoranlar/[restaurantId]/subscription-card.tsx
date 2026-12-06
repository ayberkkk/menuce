"use client";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ConfirmAction } from "@/components/app/confirm-action";
import { useServerAction } from "@/hooks/use-server-action";
import { formatKurus } from "@/lib/money";
import {
  SUBSCRIPTION_STATUS_LABEL,
  MONTHLY_PRICE_KURUS,
  type SubscriptionStatus,
} from "@/lib/subscription";
import { recordMonthlyPaymentAction } from "@/features/platform/actions";

/** Platform: restoranın abonelik durumu ve elle ödeme onayı (havale/EFT geldiğinde). */
export function SubscriptionCard({
  restaurantId,
  status,
  endsAtLabel,
  daysLeft,
  extendToLabel,
}: {
  restaurantId: string;
  status: SubscriptionStatus;
  endsAtLabel: string;
  daysLeft: number;
  extendToLabel: string;
}) {
  const { pending, run } = useServerAction();
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          Abonelik
          <Badge
            variant={
              status === "EXPIRED"
                ? "destructive"
                : status === "ACTIVE"
                  ? "default"
                  : "secondary"
            }
          >
            {SUBSCRIPTION_STATUS_LABEL[status]}
          </Badge>
        </CardTitle>
        <CardDescription>
          {status === "EXPIRED"
            ? `Süresi ${endsAtLabel} tarihinde doldu. Paneller kilitli, masadan sipariş kapalı.`
            : `${endsAtLabel} tarihine kadar açık (${daysLeft} gün).`}{" "}
          Aylık ücret {formatKurus(MONTHLY_PRICE_KURUS)}, şube sınırı yok.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <ConfirmAction
          title="Aylık ödeme alındı olarak işaretlensin mi?"
          description={`Restoranın erişimi ${extendToLabel} tarihine kadar uzar. Bu işlem denetim kaydına yazılır.`}
          confirmLabel="Ödemeyi onayla"
          pending={pending}
          onConfirm={() =>
            run(() => recordMonthlyPaymentAction(restaurantId), {
              success: "Abonelik 1 ay uzatıldı",
            })
          }
          trigger={(open) => (
            <Button onClick={open} disabled={pending}>
              Ödeme alındı · 1 ay uzat
            </Button>
          )}
        />
      </CardContent>
    </Card>
  );
}
