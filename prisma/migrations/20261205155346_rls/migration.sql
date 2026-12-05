-- ════════════════════════════════════════════════════════════════════
-- Tenant izolasyonu: Row Level Security + uygulama rolü yetkileri
--
-- Uygulama `menuce_app` rolüyle bağlanır (süper kullanıcı değil, BYPASSRLS yok).
-- Her transaction başında şu ayarlardan biri yapılır (src/server/db/tenant.ts):
--   set_config('app.restaurant_id', '<id>', true)  → yalnızca o restoranın satırları
--   set_config('app.bypass_rls', 'on', true)       → platform (süper yönetici) ve
--                                                    giriş/QR slug çözümleme gibi dar sistem işleri
-- Hiçbiri ayarlanmamışsa politikalar hiçbir satır döndürmez (varsayılan kapalı).
-- ════════════════════════════════════════════════════════════════════

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'menuce_app') THEN
    CREATE ROLE menuce_app NOLOGIN NOSUPERUSER NOBYPASSRLS;
  END IF;
END
$$;

-- Yardımcı fonksiyonlar
CREATE FUNCTION app_bypass_rls() RETURNS boolean
  LANGUAGE sql STABLE
  AS $$ SELECT coalesce(current_setting('app.bypass_rls', true), '') = 'on' $$;

CREATE FUNCTION app_restaurant_id() RETURNS text
  LANGUAGE sql STABLE
  AS $$ SELECT nullif(current_setting('app.restaurant_id', true), '') $$;

-- Yetkiler
GRANT USAGE ON SCHEMA public TO menuce_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO menuce_app;
DO $$
BEGIN
  -- shadow veritabanında bu tablo olmayabilir
  IF to_regclass('public._prisma_migrations') IS NOT NULL THEN
    REVOKE ALL ON TABLE "_prisma_migrations" FROM menuce_app;
  END IF;
END
$$;
GRANT EXECUTE ON FUNCTION app_bypass_rls(), app_restaurant_id() TO menuce_app;
-- Sonraki migration'larda oluşturulacak tablolar için de geçerli olsun
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO menuce_app;

-- Restaurant: kendi kaydı
ALTER TABLE "Restaurant" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Restaurant" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "Restaurant"
  USING (app_bypass_rls() OR "id" = app_restaurant_id())
  WITH CHECK (app_bypass_rls() OR "id" = app_restaurant_id());

-- restaurantId sütunu olan tüm tablolar
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'User', 'Membership', 'Branch', 'Menu', 'Category', 'MenuItem',
    'BranchItemOverride', 'Table', 'Check', 'Order', 'OrderItem',
    'Discount', 'Payment', 'AuditLog'
  ]
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format(
      'CREATE POLICY tenant_isolation ON %I
         USING (app_bypass_rls() OR "restaurantId" = app_restaurant_id())
         WITH CHECK (app_bypass_rls() OR "restaurantId" = app_restaurant_id())',
      t
    );
  END LOOP;
END
$$;

-- Bir masada aynı anda en fazla bir açık adisyon
CREATE UNIQUE INDEX "Check_one_open_per_table"
  ON "Check" ("tableId")
  WHERE "status" IN ('OPEN', 'BILL_REQUESTED');

-- Para / adet tutarlılığı
ALTER TABLE "MenuItem"  ADD CONSTRAINT "MenuItem_price_nonneg"   CHECK ("priceKurus" >= 0);
ALTER TABLE "OrderItem" ADD CONSTRAINT "OrderItem_qty_positive"  CHECK ("quantity" > 0);
ALTER TABLE "OrderItem" ADD CONSTRAINT "OrderItem_void_range"    CHECK ("voidedQuantity" >= 0 AND "voidedQuantity" <= "quantity");
ALTER TABLE "OrderItem" ADD CONSTRAINT "OrderItem_price_nonneg"  CHECK ("unitPriceKurus" >= 0);
ALTER TABLE "Payment"   ADD CONSTRAINT "Payment_amount_positive" CHECK ("amountKurus" > 0);
ALTER TABLE "Discount"  ADD CONSTRAINT "Discount_amount_nonneg"  CHECK ("amountKurus" >= 0);

-- Rol ↔ şube tutarlılığı: yönetici şubesiz, garson/kasa şubeli
ALTER TABLE "Membership" ADD CONSTRAINT "Membership_role_branch" CHECK (
  ("role" = 'RESTAURANT_ADMIN' AND "branchId" IS NULL) OR
  ("role" IN ('WAITER', 'CASHIER') AND "branchId" IS NOT NULL)
);
-- Aynı kullanıcıya aynı şubede aynı rol iki kez verilmesin (branchId NULL olsa da)
CREATE UNIQUE INDEX "Membership_user_branch_role"
  ON "Membership" ("userId", coalesce("branchId", ''), "role");

-- Süper yönetici restorana bağlı olamaz; diğerleri bir restorana bağlı olmalı
ALTER TABLE "User" ADD CONSTRAINT "User_superadmin_restaurant" CHECK (
  ("isSuperAdmin" AND "restaurantId" IS NULL) OR
  (NOT "isSuperAdmin" AND "restaurantId" IS NOT NULL)
);
