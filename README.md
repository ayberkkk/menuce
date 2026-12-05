# Menüce

> Menün cebinde.

Çok restoranlı, çok şubeli QR menü ve sipariş sistemi. Plan: [`docs/PLAN.md`](docs/PLAN.md)

> Bu README geliştirme için hızlı başlangıçtır. Deploy ve yedekleme notları (f) aşamasında eklenecek.

## Yerel geliştirme

Gereksinimler: Node 24, Docker.

```bash
cp .env.example .env          # şifreleri ve AUTH_SECRET'ı değiştirin (openssl rand -base64 32)
npm install                   # postinstall: prisma generate
docker compose up -d db       # PostgreSQL 17 → 127.0.0.1:5442
npm run db:migrate            # migration'lar (RLS politikaları dahil)
npm run db:seed               # örnek veri
npm run dev                   # http://localhost:3000
```

Seed hesapları (şifreler `.env` içindeki `SEED_*_PASSWORD`):

| Hesap | Rol |
|---|---|
| `admin@menuce.local` | Süper yönetici |
| `yonetici@ornekkebap.local` | Restoran yöneticisi |
| `garson1@ornekkebap.local` | Garson, Kadıköy |
| `garson2@ornekkebap.local` | Garson, Beşiktaş |
| `kasa1@ornekkebap.local` | Kasa, Kadıköy (iptal/indirim yetkili) |
| `garsonkasa@ornekkebap.local` | Garson + kasa, Beşiktaş |

## Testler

`.env.test` dosyasında `DATABASE_URL`, `APP_DATABASE_URL` ve `AUTH_SECRET` olmalı.
İlk ikisi `.env`'dekilerin aynısıdır, yalnızca veritabanı adı `menuce_test` olur.

```bash
npm test
```

Testler gerçek PostgreSQL'e karşı çalışır. Başlarken `menuce_test` veritabanının şemasını
sıfırlayıp migration'ları uygular (yalnızca adı `_test` ile biten veritabanında çalışır).
`menuce_test`, `CREATE_TEST_DB=true` ise Postgres konteyneri ilk açılışta oluşturur.

## Tenant izolasyonu: nasıl çalışır

Bir restoran asla başka restoranın verisine erişemez. Üç katman:

1. **Uygulama:** her sayfa/action önce `requireAuth / requireTenant / requireBranchRole`
   (`src/server/auth/session.ts`) çağırır. `restaurantId` her zaman oturumdan gelir.
2. **Prisma uzantısı:** veriye yalnızca `withTenant(ctx, db => …)` (`src/server/db/tenant.ts`)
   ile erişilir; her sorguya `restaurantId` filtresi otomatik eklenir.
3. **PostgreSQL RLS:** uygulama `menuce_app` rolüyle (süper kullanıcı değil) bağlanır;
   her transaction'da `app.restaurant_id` ayarlanır ve politikalar ham SQL dahil her sorguyu
   sınırlar. İlişkiler `(id, restaurantId)` bileşik anahtarlarıyla kurulduğu için çapraz
   restoran bağlantısı veritabanı seviyesinde de imkânsızdır.

Kurallar:
- `@/server/db/client` (ham istemci) doğrudan import edilemez (ESLint).
- `withSystem` (RLS'i atlar) yalnızca `src/server/auth`, `src/server/services/platform`,
  `src/server/services/public` içinde kullanılabilir (ESLint).
- Yeni bir tabloya `restaurantId` + RLS politikası eklenmeli; `tests/integration/rls.test.ts`
  RLS'i unutulan tabloyu yakalar.

## QR menü

- Müşteri adresi: `/m/{restoran-slug}/{şube-slug}` (giriş yok). `/m/{restoran-slug}` tek şube varsa
  doğrudan menüye, birden fazlaysa şube seçimine gider.
- QR kodu ve masa kartları: Panel → Şubeler → şube → **QR menü** kartı (PNG ve A4'e 4'lü PDF).
- QR'a yazılan adresin kökü `PUBLIC_BASE_URL`'dir (yoksa `AUTH_URL`). Üretimde müşterilerin
  telefonundan açılabilen `https://` alan adını yazın. Şube veya restoran kısa adı değişirse
  basılı QR kodlar eski adrese gider; yeniden basılmalıdır.
- Menü sayfası önbellekten sunulur. Menü, stok, şube veya restoran ayarı değişince ilgili
  restoranın önbelleği hemen geçersiz kılınır (`src/server/public/`).

## Docker ile çalıştırma

```bash
docker compose up -d --build                         # db → migrate → app (http://localhost:3000)
docker compose run --rm migrate npx prisma db seed   # ilk kurulumda örnek veri (isteğe bağlı)
```

Veritabanı rolleri:
- `POSTGRES_USER` (sahip): migration ve seed.
- `menuce_app` (`APP_DB_PASSWORD`): uygulamanın çalışma anı rolü, RLS'e tabi.
  Postgres konteyneri ilk açılışta oluşturur: `docker/postgres/01-roles.sh`.
