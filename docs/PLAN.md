# Menüce — Uygulama Planı (v1, onaylandı)

> Menün cebinde.

## 0. Sürüm ve araç kararları

| Konu | Seçim | Not |
|---|---|---|
| Çalışma ortamı | Node 24 LTS | Docker imajı `node:24-alpine` |
| Framework | Next.js 16 (App Router), TypeScript strict | `output: "standalone"` |
| ORM | Prisma **7.10.x** (son kararlı) | npm `latest` etiketi şu an 8.0 RC, onu kullanmıyoruz |
| Veritabanı | PostgreSQL 17 | |
| Kimlik doğrulama | Auth.js (`next-auth@5` beta, sürüm sabitlenir), Credentials + JWT oturum | Şifre: `@node-rs/argon2` (argon2id, native derleme gerektirmez) |
| UI | Tailwind 4 + shadcn/ui, `lucide-react`, sürükle-bırak için `@dnd-kit` | |
| Doğrulama | Zod 4, her Server Action ve Route Handler girişinde | |
| Gerçek zamanlı | SSE (Route Handler) + `pg` ile ayrı bir LISTEN bağlantısı | Redis yok |
| QR / PDF | `qrcode` (PNG/SVG), `pdf-lib` (A4/A6 masa kartı) | |
| Görsel | Yerel disk (`/data/uploads` Docker volume), `sharp` ile webp + boyutlandırma | Depolama arayüzü soyut; ileride S3 eklenebilir |
| Test | Vitest (birim + gerçek Postgres'e karşı entegrasyon), Playwright (kritik akışlar için az sayıda e2e) | |
| Paket yöneticisi | npm | (makinede pnpm yoktu) |

### Uygulama sırasında netleşenler (a aşaması)
- Next.js 16'nın varsayılanı olan `cacheComponents` kapalı. Oturuma bağlı paneller her istekte dinamik render ediliyor; QR menü `revalidateTag` ile önbelleğe alınacak.
- Yetkisiz erişimde `/yetkisiz` sayfasına yönlendiriliyor. Başka restoranın veya pasif şubenin adresi 404 veriyor.
- Yerel Postgres host portu 5442 (5432 başka projede dolu). Test veritabanı `menuce_test`.
- Prisma CLI'nin bağımlılığı `effect`, güvenlik açığı nedeniyle `overrides` ile 3.22.6'ya sabitlendi.
- Giriş denemeleri bellek içi sınırlı: aynı e-posta ve IP için 15 dakikada 5 hatalı deneme. Tek sunucu için yeterli.

### Uygulama sırasında netleşenler (b aşaması)
- Katmanlar: `src/server/services/*` (iş kuralı + Zod + `withTenant`), `src/features/*/actions.ts` (server action: yetki kontrolü, `runAction`, `revalidatePath`), `src/app/**` (ekranlar).
- Menü kopyalama tam bir kopya üretir (kategoriler, ürünler, görsel yolları); görsel dosyası, onu kullanan son ürün silinince diskten silinir.
- "Bu şubeye özel yap": paylaşılan menü kopyalanır ve yalnızca o şubenin stok/gizleme ayarları yeni menüye taşınır. "Başka menüye bağla" şube ayarlarını sıfırlar.
- Açık hesabı olan şube veya masa pasife alınamaz. Geçmişi olan masa silinmez, pasife alınır.
- Personel pasife alma ve şifre sıfırlama `sessionVersion`'ı artırır; açık oturumlar hemen düşer. Yönetici kendi yöneticiliğini kaldıramaz, kendini pasife alamaz; en az bir aktif yönetici kalmak zorunda.
- Görseller sharp ile döndürülüp küçültülür (ürün 1200 px, logo 512 px) ve webp olarak saklanır; orijinal dosya ve EXIF tutulmaz. En fazla 5 MB.
- Sıralama sürükle-bırak ile; klavyeyle de yapılabilir (tutamaca odaklan, Boşluk, oklar, Boşluk).

### Uygulama sırasında netleşenler (c aşaması)
- QR menü iki adımda okunur: slug → kimlik çözümlemesi `withSystem` ile (yalnızca kimlik döner), menü verisi `withTenant` ile (RLS altında). Yalnızca müşteriye gösterilecek alanlar seçilir.
- Önbellek: `cacheComponents` kapalı olduğu için `unstable_cache` + etiket. Etiketler `public:slugs` (adres çözümlemeleri) ve `public:r:{restaurantId}` (menü verisi). İlgili server action'lar `revalidateTag(…, { expire: 0 })` çağırır; "tükendi" bir sonraki istekte görünür. Güvenlik ağı: 1 saat.
- Garsonun stok değişikliği (d aşaması) de aynı `revalidatePublicMenu` yardımcısını kullanacak.
- QR kod şube başınadır (masa başına değil); PDF'te her aktif masa için masa adı yazılı bir kart basılır. Masa yoksa 4 genel kart.
- PDF `pdf-lib` ile üretilir; Türkçe karakterler için Geist yazı tipi gömülür (`assets/fonts`, OFL). QR, PDF'e vektör olarak çizilir. Hata düzeltme seviyesi M.
- QR'daki adresin kökü `PUBLIC_BASE_URL` (yoksa `AUTH_URL`).

### Uygulama sırasında netleşenler (d aşaması)
- Masa başına en fazla bir açık hesap (OPEN / BILL_REQUESTED). İlk sipariş hesabı açar; eşzamanlı gönderimler `SELECT … FOR UPDATE` + benzersizlik ile tek hesapta birleşir.
- Sipariş gönderimi idempotent: istemci sepetle birlikte bir `clientRequestId` (UUID) saklar; ağ hatasında aynı kimlikle tekrar gönderilir, sunucu ikinci kez yazmaz (`Order.@@unique([restaurantId, clientRequestId])`).
- Sipariş kalemleri ad ve fiyatın kopyasını tutar; menü fiyatı sonradan değişse de hesap değişmez.
- "Hesap istendi" sonrası yeni sipariş gelirse hesap yeniden OPEN olur.
- Toplamlar her değişiklikte yeniden hesaplanır: ara toplam = Σ birim × (adet − iptal); indirimler sırayla (yüzde, o anki ara toplam üzerinden), toplamı sıfırın altına düşürmez. Ödenen = iade edilmemiş ödemeler.
- Ödeme kalan tutarı aşamaz; fazlası yalnızca nakitte "verilen para → para üstü" olarak kaydedilir.
- Kapatma: ödenen = toplam ve ara toplam > 0. Tüm kalemleri iptal edilmiş hesap kapatılmaz, iptal edilir. %100 indirimli (ikram) hesap ödemesiz kapanabilir.
- İptal / indirim / iade: yönetici her zaman, kasiyer yalnızca `canVoidAndDiscount` ile. Ödenen tutarı yeni toplamın üstüne çıkaracak iptal/indirim reddedilir (önce iade). Hepsi gerekçeli ve AuditLog'a yazılır. İade kapanmış hesapta da yapılabilir; hesap kapalı kalır.
- Canlı olaylar: `pg_notify('menuce_events', {t,r,b,c})` aynı transaction içinde → yalnızca commit edilen değişiklik yayılır. Süreç başına tek LISTEN bağlantısı; SSE `/api/sube/{id}/olaylar`. İstemci olayda `router.refresh()` yapar, yeniden bağlanınca tam yenileme. Veri SSE'den değil sunucu bileşeninden gelir (olay yalnızca "yenile" sinyalidir).
- Kasa uyarısı: yeni sipariş / hesap isteğinde kart 10 sn vurgulanır, Web Audio ile ses (ilk dokunuştan sonra; açılıp kapatılabilir).
- Transaction içinde `Promise.all` kullanılmaz (tek bağlantı). Prisma'nın kendi iç içe sorgularından gelen pg@9 kullanımdan kaldırma uyarısı upstream konusu.

### Uygulama sırasında netleşenler (tasarım)
- Yönetim ve platform panelleri cross-brow yönetim dilini kullanır: sabit koyu yan menü (gruplu, mono etiketli), yapışkan üst çubuk, Manrope başlık / DM Sans gövde / DM Mono etiket, açık gri zemin + beyaz kartlar, mor vurgu (`iris`). Ortak bileşenler: `AdminShell`, `PageHeader`, `StatTile`, `Panel`, `StatusBadge`, `MonoLabel`.
- QR menü mobil öncelikli: restoran renginde başlık bandı, yapışkan kategori çubuğu + arama, ürün adı 17 px / açıklama 14 px, sağda sabit boyutlu fotoğraf, ürüne dokununca alttan açılan ayrıntı paneli (büyük fotoğraf, alerjen). Restoran renkleri `:root` değişkenleri olarak yazılır (`--brand`, `--brand-accent`).

### Uygulama sırasında netleşenler (e aşaması)
- Rapor dönemi hesabın **kapanış** anına göre, İstanbul takvim günleri, iki uç dahil; en fazla 366 gün. 62 güne kadar günlük, üstü aylık seri.
- Ciro = kapanan hesapların `paidKurus` toplamı (iade edilince düşer). Ürün / personel / saat kırılımları brüt satıştır (indirim hesaba uygulandığı için kaleme dağıtılmaz); ekranda böyle etiketlenir.
- Saatlik yoğunluk siparişin verildiği saate göre. Personel kırılımı siparişi gönderen kişiye göre.
- Toplamalar SQL'de; zaman sütunları saat dilimsiz `timestamp` (UTC) olduğu için `(t AT TIME ZONE 'UTC') AT TIME ZONE 'Europe/Istanbul'` kullanılır (tek adım ters çevirir; testle sabitlendi).
- CSV: UTF-8 BOM, `;` ayırıcı, ondalık virgül (Türkçe Excel doğrudan açar); `=`, `+`, `-`, `@` ile başlayan metin hücreleri `'` ile etkisizleştirilir.
- Denetim kaydı: en yeniden eskiye, 50'lik imleçli sayfalama; tarih / işlem / şube filtresi; her kayıt okunur özet + ham önce/sonra.

### Uygulama sırasında netleşenler (f aşaması)
- Üretim: `docker-compose.prod.yml` eki + Caddy (otomatik HTTPS). Veritabanı ve uygulama dışarıya port açmaz. `.env`'de `COMPOSE_FILE` ile ek her komutta otomatik kullanılır.
- Yedek: `scripts/backup.sh` (pg_dump özel biçim + görseller tar.gz, doğrulama, saklama süresi), `scripts/restore.sh` (onaylı, tek işlemde, isteğe bağlı başka veritabanına). Yerel ortamda yedek → ayrı veritabanına geri yükleme denendi: satır sayıları, RLS politikaları ve `menuce_app` yetkileri birebir geldi; uygulama rolü kiracı seçmeden 0 satır görüyor.
- Seed: `SEED_SAMPLE_DATA=false` ile yalnızca süper yönetici (üretim).

## 1. Klasör yapısı

```
menuce/
├─ docker-compose.yml          # app + postgres (+ test için postgres-test profili)
├─ Dockerfile                  # multi-stage, standalone çıktı
├─ .env.example
├─ prisma/
│  ├─ schema.prisma
│  ├─ migrations/              # Prisma migration'ları + RLS için elle yazılmış SQL
│  └─ seed.ts
├─ src/
│  ├─ app/
│  │  ├─ (public)/m/[restaurantSlug]/[branchSlug]/page.tsx   # QR menü (ISR)
│  │  ├─ (auth)/giris/page.tsx
│  │  ├─ (platform)/platform/...                              # süper yönetici
│  │  ├─ (panel)/panel/...                                    # restoran yöneticisi
│  │  ├─ (sube)/sube/[branchId]/garson/...                    # garson (tablet/telefon)
│  │  ├─ (sube)/sube/[branchId]/kasa/...                      # kasa
│  │  └─ api/
│  │     ├─ auth/[...nextauth]/route.ts
│  │     ├─ sube/[branchId]/olaylar/route.ts                  # SSE
│  │     ├─ qr/[branchId]/route.ts                            # PNG/PDF
│  │     ├─ raporlar/csv/route.ts
│  │     └─ uploads/[...path]/route.ts                        # görsel servis
│  ├─ server/                  # yalnızca sunucu (import "server-only")
│  │  ├─ db/
│  │  │  ├─ client.ts          # temel Prisma istemcisi (yalnızca bu klasörde kullanılır)
│  │  │  ├─ tenant.ts          # tenantDb(ctx): RLS + kapsam uzantısı
│  │  │  └─ platform.ts        # platformDb(): yalnızca süper yönetici
│  │  ├─ auth/                 # Auth.js ayarı, oturum → AuthContext, yetki kontrolleri
│  │  ├─ realtime/             # LISTEN bağlantısı, olay yayıcı, notify()
│  │  ├─ services/             # iş kuralları: menu, branch, staff, table, order, check, payment, report, audit
│  │  └─ storage/              # görsel depolama arayüzü + yerel disk sürücüsü
│  ├─ features/                # özellik bazlı UI + server action'lar (menu-editor, waiter, cashier, reports, ...)
│  ├─ components/ui/           # shadcn bileşenleri
│  └─ lib/                     # money.ts (kuruş ↔ "₺1.234,50"), slug, tarih (Europe/Istanbul), zod şemaları
└─ tests/
   ├─ integration/             # tenant izolasyon testleri, servis testleri (gerçek DB)
   └─ e2e/                     # Playwright: garson → kasa → ödeme akışı
```

Kural: `src/server/db/client.ts` dışında kimse ham Prisma istemcisine dokunmaz. Bunu ESLint
`no-restricted-imports` kuralı ile zorunlu kılıyoruz.

## 2. Prisma şeması (tam taslak)

Bütün kiracı verisinde `restaurantId` sütunu **tekrarlanarak** tutulur (alt tablolarda da).
Bunun iki faydası var: RLS politikası her tabloda tek satırlık kalır, ve bileşik yabancı
anahtarlar `(id, restaurantId)` sayesinde **bir restorandaki kayıt başka restoranın kaydına
veritabanı seviyesinde bağlanamaz** (ör. A restoranının şubesi B'nin menüsüne bağlanamaz).

```prisma
generator client {
  provider = "prisma-client"
  output   = "../src/generated/prisma"
}

datasource db {
  provider = "postgresql"
}

// ───────────── Kimlik ve yetki ─────────────

enum Role {
  RESTAURANT_ADMIN   // restoran yöneticisi (branchId = null)
  WAITER             // garson (branchId zorunlu)
  CASHIER            // kasa (branchId zorunlu)
}

model User {
  id            String       @id @default(cuid())
  email         String       @unique            // küçük harfe çevrilmiş
  name          String
  passwordHash  String
  isSuperAdmin  Boolean      @default(false)
  isActive      Boolean      @default(true)
  restaurantId  String?                         // süper yönetici için null; diğerleri tek restorana ait
  restaurant    Restaurant?  @relation(fields: [restaurantId], references: [id])
  memberships   Membership[]
  createdAt     DateTime     @default(now())
  updatedAt     DateTime     @updatedAt

  @@index([restaurantId])
}

model Membership {
  id            String     @id @default(cuid())
  restaurantId  String
  userId        String
  branchId      String?                          // RESTAURANT_ADMIN için null
  role          Role
  // kasiyere iptal/indirim yetkisi verilebilir (bkz. açık sorular)
  canVoidAndDiscount Boolean @default(false)
  user          User       @relation(fields: [userId], references: [id], onDelete: Cascade)
  branch        Branch?    @relation(fields: [branchId, restaurantId], references: [id, restaurantId])
  restaurant    Restaurant @relation(fields: [restaurantId], references: [id])
  createdAt     DateTime   @default(now())

  @@unique([userId, branchId, role])
  @@index([restaurantId])
}

// ───────────── Restoran / şube ─────────────

model Restaurant {
  id           String   @id @default(cuid())
  slug         String   @unique
  name         String
  isActive     Boolean  @default(true)
  logoPath     String?
  primaryColor String   @default("#0F766E")    // QR menü markalama
  accentColor  String   @default("#F59E0B")
  createdAt    DateTime @default(now())
  updatedAt    DateTime @updatedAt

  branches    Branch[]
  menus       Menu[]
  users       User[]
  memberships Membership[]
  // ... diğer ilişkiler
}

model Branch {
  id           String   @id @default(cuid())
  restaurantId String
  slug         String                          // restoran içinde benzersiz
  name         String
  address      String?
  isActive     Boolean  @default(true)
  menuId       String
  restaurant   Restaurant @relation(fields: [restaurantId], references: [id])
  menu         Menu       @relation(fields: [menuId, restaurantId], references: [id, restaurantId])
  tables       Table[]
  overrides    BranchItemOverride[]
  createdAt    DateTime @default(now())
  updatedAt    DateTime @updatedAt

  @@unique([restaurantId, slug])
  @@unique([id, restaurantId])
}

// ───────────── Menü ─────────────

model Menu {
  id           String     @id @default(cuid())
  restaurantId String
  name         String                          // "Ana Menü", "Kadıköy Menüsü"
  copiedFromId String?                         // "bu şubeye özel yap" ile kopyalandıysa kaynak
  restaurant   Restaurant @relation(fields: [restaurantId], references: [id])
  branches     Branch[]
  categories   Category[]
  createdAt    DateTime   @default(now())
  updatedAt    DateTime   @updatedAt

  @@unique([id, restaurantId])
}

model Category {
  id           String     @id @default(cuid())
  restaurantId String
  menuId       String
  name         String
  sortOrder    Int
  isVisible    Boolean    @default(true)
  menu         Menu       @relation(fields: [menuId, restaurantId], references: [id, restaurantId], onDelete: Cascade)
  items        MenuItem[]

  @@unique([id, restaurantId])
  @@index([menuId, sortOrder])
}

model MenuItem {
  id           String   @id @default(cuid())
  restaurantId String
  categoryId   String
  name         String
  description  String?
  priceKurus   Int                             // 12550 = ₺125,50
  imagePath    String?
  allergens    String[]                        // sabit liste: gluten, süt, yumurta, fıstık, ...
  tags         String[]                        // vegan, acılı, şefin önerisi, ...
  sortOrder    Int
  isVisible    Boolean  @default(true)         // menü genelinde gizli
  category     Category @relation(fields: [categoryId, restaurantId], references: [id, restaurantId], onDelete: Cascade)
  overrides    BranchItemOverride[]
  createdAt    DateTime @default(now())
  updatedAt    DateTime @updatedAt

  @@unique([id, restaurantId])
  @@index([categoryId, sortOrder])
}

enum ItemAvailability {
  SOLD_OUT  // tükendi: QR menüde "Tükendi" etiketiyle görünür, garson ekleyemez
  HIDDEN    // bu şubede hiç görünmez
}

model BranchItemOverride {
  branchId     String
  menuItemId   String
  restaurantId String
  availability ItemAvailability
  updatedById  String
  updatedAt    DateTime @updatedAt
  branch       Branch   @relation(fields: [branchId, restaurantId], references: [id, restaurantId], onDelete: Cascade)
  menuItem     MenuItem @relation(fields: [menuItemId, restaurantId], references: [id, restaurantId], onDelete: Cascade)

  @@id([branchId, menuItemId])
}

// ───────────── Masa / adisyon / sipariş ─────────────

model Table {
  id           String   @id @default(cuid())
  restaurantId String
  branchId     String
  name         String                          // "12", "B3"
  section      String   @default("Salon")      // Salon, Bahçe, Teras... (serbest metin + öneri listesi)
  sortOrder    Int
  isActive     Boolean  @default(true)
  branch       Branch   @relation(fields: [branchId, restaurantId], references: [id, restaurantId])
  checks       Check[]

  @@unique([branchId, name])
  @@unique([id, restaurantId])
}

enum CheckStatus {
  OPEN               // masada açık hesap var (masa "dolu")
  BILL_REQUESTED     // garson "hesap istendi" dedi (masa "kasada bekliyor")
  CLOSED             // tamamen ödendi, masa boşaldı
  VOIDED             // tamamı iptal (yetkili + AuditLog)
}

// Adisyon = bir masanın açıldığı andan kapandığı ana kadar olan hesap.
// Aynı masaya yapılan her "Kasaya gönder" bu adisyona yeni bir Order olarak eklenir.
model Check {
  id             String      @id @default(cuid())
  restaurantId   String
  branchId       String
  tableId        String
  status         CheckStatus @default(OPEN)
  openedById     String
  closedById     String?
  openedAt       DateTime    @default(now())
  closedAt       DateTime?
  // önbellek alanları: servis katmanı her değişiklikte aynı transaction içinde günceller
  subtotalKurus  Int         @default(0)
  discountKurus  Int         @default(0)
  totalKurus     Int         @default(0)
  paidKurus      Int         @default(0)
  version        Int         @default(0)       // iyimser kilit (iki kasiyer aynı anda ödeme alırsa)
  table          Table       @relation(fields: [tableId, restaurantId], references: [id, restaurantId])
  orders         Order[]
  payments       Payment[]
  discounts      Discount[]

  @@unique([id, restaurantId])
  @@index([branchId, status])
  @@index([restaurantId, closedAt])
}
// + elle yazılmış SQL: CREATE UNIQUE INDEX ... ON "Check"("tableId") WHERE status IN ('OPEN','BILL_REQUESTED');
//   → bir masada aynı anda en fazla bir açık adisyon.

enum OrderSource {
  WAITER
  CUSTOMER_QR        // ileride: müşteri QR siparişi (şimdilik kullanılmıyor)
}

enum OrderStatus {
  SENT               // kasaya gönderildi
  // ileride mutfak ekranı için: PREPARING, READY, SERVED
}

model Order {
  id           String      @id @default(cuid())
  restaurantId String
  branchId     String
  checkId      String
  source       OrderSource @default(WAITER)
  status       OrderStatus @default(SENT)
  createdById  String?                         // müşteri siparişinde null olabilir
  createdAt    DateTime    @default(now())
  check        Check       @relation(fields: [checkId, restaurantId], references: [id, restaurantId])
  items        OrderItem[]

  @@unique([id, restaurantId])
  @@index([branchId, createdAt])
}

model OrderItem {
  id             String    @id @default(cuid())
  restaurantId   String
  orderId        String
  menuItemId     String?                       // ürün silinirse rapor bozulmasın diye null olabilir
  nameSnapshot   String                        // o anki ad
  unitPriceKurus Int                           // o anki fiyatın kopyası
  quantity       Int
  note           String?                       // "acısız", "az pişmiş"
  // iptal (kısmi adet iptali için yeni satır yerine voidedQuantity tutulur)
  voidedQuantity Int       @default(0)
  voidReason     String?
  voidedById     String?
  voidedAt       DateTime?
  order          Order     @relation(fields: [orderId, restaurantId], references: [id, restaurantId])

  @@index([restaurantId, menuItemId])
}

enum DiscountType { PERCENT AMOUNT }

model Discount {
  id           String       @id @default(cuid())
  restaurantId String
  checkId      String
  type         DiscountType
  value        Int                              // PERCENT: 1000 = %10,00 (baz puan); AMOUNT: kuruş
  amountKurus  Int                              // uygulandığı andaki hesaplanmış tutar
  reason       String
  createdById  String
  createdAt    DateTime     @default(now())
  check        Check        @relation(fields: [checkId, restaurantId], references: [id, restaurantId])
}

enum PaymentMethod { CASH CARD }

model Payment {
  id            String        @id @default(cuid())
  restaurantId  String
  branchId      String
  checkId       String
  amountKurus   Int
  method        PaymentMethod
  cashierId     String
  // nakitte verilen ve para üstü (bilgi amaçlı, kasada gösterilir)
  tenderedKurus Int?
  createdAt     DateTime      @default(now())
  refundedAt    DateTime?                       // iade: yetkili + AuditLog
  refundedById  String?
  check         Check         @relation(fields: [checkId, restaurantId], references: [id, restaurantId])

  @@index([restaurantId, createdAt])
}

// ───────────── Denetim kaydı ─────────────

enum AuditAction {
  ORDER_ITEM_VOID
  CHECK_VOID
  DISCOUNT_APPLY
  DISCOUNT_REMOVE
  PAYMENT_REFUND
  PRICE_CHANGE
  MENU_COPY
  STAFF_DEACTIVATE
  RESTAURANT_STATUS_CHANGE
  // ...
}

model AuditLog {
  id           String      @id @default(cuid())
  restaurantId String?                          // platform işlemleri için null
  branchId     String?
  actorId      String
  action       AuditAction
  entityType   String
  entityId     String
  before       Json?
  after        Json?
  reason       String?
  createdAt    DateTime    @default(now())

  @@index([restaurantId, createdAt])
}
```

Notlar:
- Para her yerde `Int` kuruş. Gösterim yalnızca `lib/money.ts` ile (`Intl.NumberFormat("tr-TR", {currency:"TRY"})`).
  Yüzde indirim hesaplamasında yuvarlama kuralı: kuruşa, yarım yukarı (tek fonksiyonda, testli).
- Şube kopyalama (deep copy): tek transaction içinde Menu → Category → MenuItem kopyalanır,
  görseller dosya olarak kopyalanmaz (aynı yolu paylaşır, silme referans sayımıyla yapılır),
  şubenin `menuId`'si yeni kopyaya çevrilir, **o şubenin** `BranchItemOverride` kayıtları yeni ürün id'lerine taşınır.
- Fiyat değişikliği `PRICE_CHANGE` olarak AuditLog'a yazılır. Açık adisyonlardaki eski fiyatlar değişmez (snapshot).
- Ürün silme: siparişte geçmişi olan ürün silinmez, `isVisible=false` yapılır (raporlar snapshot'tan okunduğu için silinse de bozulmaz).

## 3. Yetki modeli ve tenant izolasyonu

### 3.1 Kim neyi görür

| Rol | Kapsam | Yapabildikleri |
|---|---|---|
| Süper yönetici | Tüm platform | Restoran oluştur, aktif/pasif, restoran yöneticisi hesabı aç, platform özeti. Restoranların sipariş/ödeme detayına **girmez** (yalnızca sayılar). |
| Restoran yöneticisi | Kendi restoranı, tüm şubeler | Menü, şube, personel, masa, raporlar, iptal/indirim/iade, şube ekranlarını da açabilir |
| Garson | Atandığı şube(ler) | Masa planı, adisyon aç, sipariş ekle/kasaya gönder, "hesap istendi", ürünü tükendi yap (bkz. açık sorular) |
| Kasa | Atandığı şube(ler) | Açık hesaplar, ödeme al, hesap kapat. İptal/indirim yalnızca `canVoidAndDiscount` ise |
| Anonim (QR) | Tek şubenin yayındaki menüsü | Yalnızca okuma; pasif restoran/şubede "Menü şu an kullanılamıyor" |

Pasif restoranın kullanıcıları giriş yapamaz, pasif kullanıcı giriş yapamaz; JWT içindeki bilgi
her istekte `isActive` + `tokenVersion` kontrolüyle doğrulanır (pasife alınan personelin oturumu hemen düşer).

### 3.2 İzolasyon üç katmanda

1. **Uygulama katmanı — `AuthContext` zorunluluğu.** Her server action / route handler önce
   `requireAuth({ role, branchId })` çağırır ve bir `AuthContext { userId, restaurantId, roles, branchIds }`
   alır. Servis fonksiyonlarının hepsinin ilk parametresi bu context'tir; context olmadan veri
   katmanına ulaşmanın yolu yoktur. `restaurantId` **asla istemciden alınmaz**, her zaman oturumdan gelir.
   `branchId` istemciden gelebilir ama context'teki `branchIds` ile karşılaştırılır.

2. **Prisma uzantısı — `tenantDb(ctx)`.** Kiracı modellerindeki her `find*/update*/delete*/count/aggregate`
   sorgusuna otomatik `where.restaurantId = ctx.restaurantId`, her `create` işlemine
   `data.restaurantId = ctx.restaurantId` ekler. Unutulan bir `where` bile başka restoranı döndüremez.

3. **PostgreSQL Row Level Security (veritabanı katmanı).** Uygulama Postgres'e süper kullanıcı
   olmayan `menuce_app` rolüyle bağlanır. Tüm kiracı tablolarında:
   ```sql
   ALTER TABLE "MenuItem" ENABLE ROW LEVEL SECURITY;
   ALTER TABLE "MenuItem" FORCE ROW LEVEL SECURITY;
   CREATE POLICY tenant_isolation ON "MenuItem"
     USING ("restaurantId" = current_setting('app.restaurant_id', true))
     WITH CHECK ("restaurantId" = current_setting('app.restaurant_id', true));
   ```
   `tenantDb(ctx)` her sorguyu `SELECT set_config('app.restaurant_id', $1, true)` ile aynı
   transaction içinde çalıştırır. Değişken ayarlanmamışsa politika hiçbir satır döndürmez
   (varsayılan: kapalı). Süper yönetici işlemleri ayrı `platformDb()` üzerinden ve
   `app.bypass_rls = 'on'` ayarıyla yapılır; bu istemci yalnızca `requireSuperAdmin()` sonrası alınabilir.
   Migration'lar ayrı bir sahip rolüyle (`menuce_owner`) çalışır.

   Bileşik yabancı anahtarlar (`(id, restaurantId)`) da çapraz restoran ilişkisini veritabanında imkânsız kılar.

**QR menü (anonim):** slug → restoran/şube çözümlemesi tek, dar bir fonksiyonla yapılır
(`resolvePublicBranch(restaurantSlug, branchSlug)`), sonra o restaurantId ile `tenantDb` salt-okuma modunda kullanılır.

**SSE:** abone olurken oturum + şube yetkisi doğrulanır; LISTEN bağlantısından gelen olaylar
`branchId`'ye göre filtrelenir. Olay yükü yalnızca `{type, branchId, checkId}` taşır, istemci detayı
yetkili endpoint'ten tekrar çeker (yük içinde veri sızmaz).

### 3.3 İzolasyon testleri (aşama a'da yazılır, her aşamada genişler)
- İki restoran (A, B) + her birinde şube/personel seed'lenir.
- A'nın yöneticisi/garsonu/kasiyeri olarak B'nin her kaynağına (menü, ürün, şube, masa, adisyon,
  ödeme, rapor, QR, SSE) okuma/yazma denemesi → hepsi 404/403 ve DB'de değişiklik yok.
- Uzantıyı atlayan ham sorgu senaryosu: `app.restaurant_id` = A iken B satırı okunamaz/yazılamaz (RLS testi).
- Bileşik FK testi: A şubesini B menüsüne bağlama denemesi DB hatası verir.
- Garson, atanmadığı şubenin masa/adisyonuna erişemez; kasa yetkisi olmayan garson ödeme alamaz.
- Pasif kullanıcı/restoran oturumu reddedilir.
- Her yeni servis fonksiyonu için "B restoranı kullanıcısı çağırırsa" testi zorunlu (test şablonu hazır olacak).

## 4. Gerçek zamanlı akış (garson → kasa)

```
Garson "Kasaya gönder"
  → server action: transaction { Order + OrderItem yaz, Check toplamlarını güncelle,
                                 SELECT pg_notify('menuce_events', '{"t":"order.created","b":"<branchId>","c":"<checkId>"}') }
  → commit sonrası NOTIFY teslim edilir
Uygulama süreci: tek kalıcı `pg` LISTEN bağlantısı (bağlantı koparsa üstel geri çekilmeyle yeniden bağlanır)
  → bellekteki EventEmitter → ilgili şubenin SSE abonelerine yazılır
Kasa ekranı: EventSource('/api/sube/{id}/olaylar')
  → olay gelince açık hesap listesini yeniden çeker, ses + görsel vurgu
  → 25 sn'de bir keep-alive yorumu; yeniden bağlanınca tam liste çekilir (kaçan olay sorunu yok)
```
Olay türleri: `order.created`, `check.bill_requested`, `check.updated` (iptal/indirim), `payment.created`,
`check.closed`, `availability.changed`. Garson ekranı da aynı kanala abone olur (masa renkleri canlı güncellenir).
NOTIFY transaction içinde yapıldığı için birden fazla app replikası olsa da çalışır.

## 5. Ekran listesi

**Genel**
- `/giris` — e-posta + şifre. Girişten sonra role göre yönlendirme (birden fazla şube/rol varsa seçim ekranı).

**Süper yönetici** (`/platform`)
- Özet: aktif restoran, toplam şube, bugün/bu ay toplam sipariş sayısı
- Restoranlar listesi (arama, aktif/pasif filtresi)
- Restoran oluştur (ad, slug, ilk yönetici hesabı: ad + e-posta + geçici şifre)
- Restoran detay: aktif/pasif, yönetici ekle/şifre sıfırla

**Restoran yöneticisi** (`/panel`)
- Gösterge paneli: bugünkü ciro, açık masa sayısı, şube bazında kısa özet
- Menüler: menü listesi (hangi şubeler kullanıyor) → menü düzenleyici (kategori + ürün, sürükle-bırak sıralama, görsel yükleme, alerjen/etiket)
- Şubeler: liste, yeni şube (menü seçimi: "Mevcut menüyü kullan" / "Bu şubeye özel menü oluştur (kopyala)"), şube ayarları, "Bu şubeye özel yap" butonu, şube stok durumu (tükendi/gizli), QR indir (PNG / PDF masa kartı)
- Masalar: şube seç → masa ekle/düzenle/sırala, bölüm (Salon/Bahçe/...), toplu ekleme ("1-20")
- Personel: liste, ekle (rol: garson/kasa/ikisi, şube ataması), pasif yap, şifre sıfırla
- Raporlar: tarih aralığı + şube filtresi ("Tüm şubeler") → ciro (günlük/aylık), ödeme yöntemi dağılımı, en çok satanlar, garson bazında satış, saatlik yoğunluk, iptal/indirim/iade listesi; her tablo CSV
- Denetim kaydı: filtreli liste
- Restoran ayarları: logo, renkler, ad

**Garson** (`/sube/[id]/garson`, telefon/tablet öncelikli, büyük butonlar)
- Masa planı: bölüm sekmeleri, masa kartları renkli (boş = gri, dolu = mavi, kasada bekliyor = turuncu), masada açık tutar
- Masa detayı / sipariş: kategoriler → ürünler (tükendi olanlar pasif), adet +/-, not, sepet → **Kasaya gönder**; önceki gönderimler listesi; "Hesap istendi"
- (Opsiyonel) şube stok durumu: ürünü tükendi yap

**Kasa** (`/sube/[id]/kasa`, tablet öncelikli)
- Açık hesaplar: canlı liste (SSE), yeni siparişte ses + yanıp sönen kart, "hesap istendi" öne çıkar
- Hesap detayı: kalemler (gönderim bazında), iptal (yetkili), indirim (yetkili), ödeme al (nakit/kart, parçalı, nakitte para üstü), kalan tutar, hesabı kapat
- Bugün kapanan hesaplar (iade için)

**Müşteri** (`/m/[restoran]/[sube]`)
- Restoran logosu/renkleri, kategori sekmeleri (yapışkan), ürün kartları (görsel, ad, açıklama, fiyat, alerjen ikonları, "Tükendi")
- ISR + `revalidateTag` ile menü/stok değişince anında yenilenir

## 6. Aşamalar (her aşama sonunda çalışır halde, testler yeşil)

a) Docker + Postgres + Prisma şeması + RLS migration + seed + auth + rol yetkileri + izolasyon testleri ✅
b) Süper yönetici + restoran yöneticisi: şube, menü, menü paylaşma/kopyalama, personel, masa ✅
c) Herkese açık QR menü + QR indirme (PNG/PDF) ✅
d) Garson ekranı → kasa ekranı (SSE) + ödeme + hesap kapatma ✅
e) Raporlar + CSV + AuditLog ekranı ✅
f) README: kurulum, deploy, yedekleme (`pg_dump` cron örneği + geri yükleme) ✅
g) Ek: tanıtım sayfası (`/`), yeni giriş ekranı, `/kayit` ile anında restoran hesabı (e-posta doğrulaması yok, IP başına saatte 5 kayıt) ✅
h) Ek: QR menü görünümü sayfası (kapak, tema, düzen, köşe, karşılama, Instagram, kategori görselleri; şube başına saat/telefon/Wi-Fi) ✅
i) Ek: menü düzenleyicide fotoğraf araçları (fotoğraf özeti, "fotoğrafsızları göster", satırdan tek tık/sürükle-bırak yükleme, dosya adıyla eşleştiren toplu yükleme) ✅
j) Ek: müşterinin masa QR'ından siparişi — masa başına gizli anahtarlı QR (yenilenebilir), şube bazında aç/kapat, istek garson onayına düşer (`CustomerOrder`), onayda `placeOrder` ile kasaya geçer (kaynak `CUSTOMER_QR`); müşteri durumu canlı izler ✅
k) Ek: mutfak ekranı — yeni `KITCHEN` rolü; garsonun gönderdiği ve onaylanan QR siparişleri fiş olarak düşer: Yeni → Hazırlanıyor → Hazır (`Order.status`, zaman damgalı); hazır fiş garson ekranında "Servis edildi" ile kapanır. QR menü: ürün paneli kaldırıldı, her şey listede, sepete ekleme fotoğraftaki "+" ile ✅

Seed: süper yönetici, "Örnek Kebap" restoranı (yönetici + 2 garson + 1 kasa), 2 şube
(ikisi de aynı menüyü paylaşır), ~6 kategori / ~25 ürün, her şubede 10 masa.
Ayrıca test için ikinci bir restoran (izolasyon testlerinde kullanılır).

## 7. Varsayımlarım (itiraz etmezsen bunlarla gideceğim)

1. **"Kasada bekliyor"** = garsonun "Hesap istendi" dediği masa. Sipariş "kasaya gönderilince" masa
   "dolu" olur; kasa açık hesapları zaten görür.
2. **İptal / indirim / iade yetkisi:** restoran yöneticisi her zaman; kasiyer yalnızca personel ekranında
   "İptal/indirim yetkisi" işaretliyse. Garson gönderilmiş ürünü iptal edemez (gönderilmemiş sepetten çıkarabilir).
3. Bir kullanıcı tek bir restorana aittir (e-posta platformda benzersiz); aynı restoranda birden fazla şubeye atanabilir.
4. Garson ürünü "tükendi" yapabilir (gizleme yalnızca yönetici). Yanlışsa yalnızca yönetici yapar.
5. Hesap, ödenen toplam ≥ hesap toplamı olduğunda kapatılabilir; fazla ödeme yalnızca nakitte "para üstü" olarak kabul edilir.
6. Raporlarda gün sınırı Europe/Istanbul saat dilimine göre; "ciro" = kapanmış hesapların ödemeleri − iadeler.
7. Görseller sunucu diskinde (Docker volume) tutulur.
8. Auth.js v5 hâlâ beta etiketinde; sürümü sabitleyerek kullanıyorum (App Router ile doğal uyumlu olan bu).
