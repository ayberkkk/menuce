-- CreateEnum
CREATE TYPE "AiFeature" AS ENUM ('DESCRIBE', 'DESCRIBE_BULK', 'TRANSLATE', 'IMPORT');

-- CreateTable
CREATE TABLE "AiUsageStat" (
    "id" TEXT NOT NULL,
    "restaurantId" TEXT NOT NULL,
    "day" DATE NOT NULL,
    "feature" "AiFeature" NOT NULL,
    "requests" INTEGER NOT NULL DEFAULT 0,
    "failures" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "AiUsageStat_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AiUsageStat_day_idx" ON "AiUsageStat"("day");

-- CreateIndex
CREATE UNIQUE INDEX "AiUsageStat_id_restaurantId_key" ON "AiUsageStat"("id", "restaurantId");

-- CreateIndex
CREATE UNIQUE INDEX "AiUsageStat_restaurantId_day_feature_key" ON "AiUsageStat"("restaurantId", "day", "feature");

-- AddForeignKey
ALTER TABLE "AiUsageStat" ADD CONSTRAINT "AiUsageStat_restaurantId_fkey" FOREIGN KEY ("restaurantId") REFERENCES "Restaurant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "AiUsageStat" ADD CONSTRAINT "AiUsageStat_counts_nonneg" CHECK ("requests" >= 0 AND "failures" >= 0);

-- Kiracı izolasyonu
ALTER TABLE "AiUsageStat" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "AiUsageStat" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "AiUsageStat"
  USING (app_bypass_rls() OR "restaurantId" = app_restaurant_id())
  WITH CHECK (app_bypass_rls() OR "restaurantId" = app_restaurant_id());
