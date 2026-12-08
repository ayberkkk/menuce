-- Çok dilli menü, saatli fırsatlar, QR menü bağlantıları ve menü ziyaret sayacı

-- CreateEnum
CREATE TYPE "VisitSource" AS ENUM ('QR', 'TABLE', 'GOOGLE', 'LINK');

-- AlterTable
ALTER TABLE "Category" ADD COLUMN     "translations" JSONB NOT NULL DEFAULT '{}';

-- AlterTable
ALTER TABLE "MenuItem" ADD COLUMN     "campaignDays" INTEGER[] DEFAULT ARRAY[]::INTEGER[],
ADD COLUMN     "campaignEnd" INTEGER,
ADD COLUMN     "campaignLabel" TEXT,
ADD COLUMN     "campaignOnly" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "campaignPriceKurus" INTEGER,
ADD COLUMN     "campaignStart" INTEGER,
ADD COLUMN     "translations" JSONB NOT NULL DEFAULT '{}';

-- AlterTable
ALTER TABLE "Restaurant" ADD COLUMN     "getirUrl" TEXT,
ADD COLUMN     "googleReviewUrl" TEXT,
ADD COLUMN     "menuLanguages" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "trendyolUrl" TEXT,
ADD COLUMN     "yemeksepetiUrl" TEXT;

-- CreateTable
CREATE TABLE "MenuVisitStat" (
    "id" TEXT NOT NULL,
    "restaurantId" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "day" DATE NOT NULL,
    "hour" INTEGER NOT NULL,
    "source" "VisitSource" NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "MenuVisitStat_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "MenuVisitStat_restaurantId_day_idx" ON "MenuVisitStat"("restaurantId", "day");

-- CreateIndex
CREATE UNIQUE INDEX "MenuVisitStat_id_restaurantId_key" ON "MenuVisitStat"("id", "restaurantId");

-- CreateIndex
CREATE UNIQUE INDEX "MenuVisitStat_branchId_day_hour_source_key" ON "MenuVisitStat"("branchId", "day", "hour", "source");

-- AddForeignKey
ALTER TABLE "MenuVisitStat" ADD CONSTRAINT "MenuVisitStat_branchId_restaurantId_fkey" FOREIGN KEY ("branchId", "restaurantId") REFERENCES "Branch"("id", "restaurantId") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "MenuItem" ADD CONSTRAINT "MenuItem_campaign_price_nonneg" CHECK ("campaignPriceKurus" IS NULL OR "campaignPriceKurus" >= 0);
ALTER TABLE "MenuItem" ADD CONSTRAINT "MenuItem_campaign_window" CHECK (
  ("campaignStart" IS NULL OR "campaignStart" BETWEEN 0 AND 1440) AND ("campaignEnd" IS NULL OR "campaignEnd" BETWEEN 0 AND 1440)
);
ALTER TABLE "MenuVisitStat" ADD CONSTRAINT "MenuVisitStat_hour_range" CHECK ("hour" BETWEEN 0 AND 23);
ALTER TABLE "MenuVisitStat" ADD CONSTRAINT "MenuVisitStat_count_nonneg" CHECK ("count" >= 0);

-- Kiracı izolasyonu
ALTER TABLE "MenuVisitStat" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "MenuVisitStat" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "MenuVisitStat"
  USING (app_bypass_rls() OR "restaurantId" = app_restaurant_id())
  WITH CHECK (app_bypass_rls() OR "restaurantId" = app_restaurant_id());
