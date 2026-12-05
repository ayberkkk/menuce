-- Müşterinin masa QR'ından sipariş vermesi (garson onaylı)

ALTER TABLE "Branch" ADD COLUMN "qrOrdering" BOOLEAN NOT NULL DEFAULT false;

-- Var olan masalara da anahtar verilir (DEFAULT her satır için ayrı hesaplanır)
ALTER TABLE "Table" ADD COLUMN "qrToken" TEXT NOT NULL DEFAULT replace(gen_random_uuid()::text, '-', '');
CREATE UNIQUE INDEX "Table_qrToken_key" ON "Table"("qrToken");

CREATE TYPE "CustomerOrderStatus" AS ENUM ('PENDING', 'ACCEPTED', 'REJECTED');

CREATE TABLE "CustomerOrder" (
    "id" TEXT NOT NULL,
    "restaurantId" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "tableId" TEXT NOT NULL,
    "status" "CustomerOrderStatus" NOT NULL DEFAULT 'PENDING',
    "items" JSONB NOT NULL,
    "totalKurus" INTEGER NOT NULL,
    "note" TEXT,
    "clientRequestId" TEXT NOT NULL,
    "orderId" TEXT,
    "decidedById" TEXT,
    "decidedAt" TIMESTAMP(3),
    "rejectReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CustomerOrder_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "CustomerOrder_id_restaurantId_key" ON "CustomerOrder"("id", "restaurantId");
CREATE UNIQUE INDEX "CustomerOrder_restaurantId_clientRequestId_key" ON "CustomerOrder"("restaurantId", "clientRequestId");
CREATE INDEX "CustomerOrder_branchId_status_createdAt_idx" ON "CustomerOrder"("branchId", "status", "createdAt");
CREATE INDEX "CustomerOrder_tableId_createdAt_idx" ON "CustomerOrder"("tableId", "createdAt");

ALTER TABLE "CustomerOrder" ADD CONSTRAINT "CustomerOrder_branchId_restaurantId_fkey" FOREIGN KEY ("branchId", "restaurantId") REFERENCES "Branch"("id", "restaurantId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CustomerOrder" ADD CONSTRAINT "CustomerOrder_tableId_restaurantId_fkey" FOREIGN KEY ("tableId", "restaurantId") REFERENCES "Table"("id", "restaurantId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CustomerOrder" ADD CONSTRAINT "CustomerOrder_total_nonneg" CHECK ("totalKurus" >= 0);

-- Kiracı izolasyonu
ALTER TABLE "CustomerOrder" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "CustomerOrder" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "CustomerOrder"
  USING (app_bypass_rls() OR "restaurantId" = app_restaurant_id())
  WITH CHECK (app_bypass_rls() OR "restaurantId" = app_restaurant_id());
