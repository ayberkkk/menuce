-- Garson cihazının istek kimliği: aynı sipariş gönderimi tekrar gelirse ikinci kez yazılmaz.
ALTER TABLE "Order" ADD COLUMN "clientRequestId" TEXT;

CREATE UNIQUE INDEX "Order_restaurantId_clientRequestId_key" ON "Order"("restaurantId", "clientRequestId");
