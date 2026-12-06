# Menüce

> Menün cebinde.

Restoranlar için QR menü ve sipariş sistemi. Müşteri masadaki QR kodu okutur, sipariş garsona,
mutfağa ve kasaya anında düşer; tüm şubeler tek panelden yönetilir.

## Menüce ile neler kolaylaşıyor?

| Eskiden | Menüce ile |
|---|---|
| Menü değişince yeniden baskı | Fiyatı, ürünü, fotoğrafı panelden değiştirirsiniz; QR menü anında güncellenir |
| "Bu bitti mi?" diye mutfağa koşmak | Tükenen ürün tek dokunuşla işaretlenir, menüde "Tükendi" yazar, sipariş edilemez |
| Garsonu beklemek, el kaldırmak | Müşteri masadan sipariş verir; garson onaylar, sipariş mutfağa gider |
| Kâğıt adisyon, okunmayan el yazısı | Sipariş notuyla birlikte (ör. "acısız") mutfak ekranına düşer |
| "Benim yemeğim nerede?" | Mutfak fişi Yeni → Hazırlanıyor → Hazır diye ilerletir; hazır olunca garsona sesli bildirim gelir |
| Hesap çıkarırken hesap makinesi | Kasa açık hesapları canlı görür; nakit, kart, parçalı ödeme, para üstü, indirim hazır |
| Gün sonu defter tutmak | Günlük ciro, ödeme yöntemi, saatlik yoğunluk, en çok satanlar, personel satışları; hepsi CSV iner |
| Her şube için ayrı düzen | Ortak ya da şubeye özel menü, şube bazında masa, personel ve stok, hepsi tek panelde |

### Kime ne kazandırır?

- **Müşteri:** Uygulama indirmeden telefonda fotoğraflı, alerjen bilgili, aranabilir menü. Açık/kapalı durumu,
  Wi-Fi şifresi (tek dokunuşla kopyalanır), yol tarifi ve telefon aynı ekranda. Masadan sipariş verir,
  durumunu (onay bekliyor / onaylandı) canlı izler.
- **Garson:** Masa planında boş, dolu ve hesap isteyen masalar bir bakışta. Tabletten notlu sipariş; bağlantı
  kopsa bile aynı sipariş iki kez gitmez. QR siparişleri onaylar, mutfağın "hazır" dediğini görüp servis eder.
- **Mutfak:** Siparişler büyük ekranda sütunlar halinde; fişi sürükleyerek ya da düğmeyle ilerletir. Bekleyen
  fişler 10 ve 20 dakikada renk değiştirir, yeni sipariş sesle uyarır, hatalı dokunuş geri alınır.
- **Kasa:** Yeni sipariş ve hesap isteği sesli gelir. Parçalı ödeme, indirim, ürün iptali ve yetki kontrolü.
- **Restoran sahibi:** Menü, şube, personel ve raporlar tek panelde. Her işlem denetim kaydına yazılır;
  personel yalnızca kendi şubesinde, kendi görevinin ekranını görür.

### Neden güvenilir?

- Her restoranın verisi veritabanı düzeyinde (PostgreSQL RLS) ayrılmıştır; bir restoran başkasının menüsünü,
  siparişini ya da raporunu göremez. Bu, otomatik testlerle her değişiklikte doğrulanır.
- Para kuruş cinsinden tutulur; yuvarlama hatası olmaz.
- Kurulum gerektirmez: telefon, tablet ya da bilgisayarda tarayıcıda çalışır.

### Fiyat

İlk 7 gün ücretsiz, kredi kartı istenmez. Sonra tek plan: **aylık 249,99 TL**. Şube, masa ve personel sayısında
ek ücret yok.

---

Plan ve teknik kararlar: [`docs/PLAN.md`](docs/PLAN.md). Aşağıdaki bölümler geliştirme ve kurulum içindir.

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

> Geliştirmede uygulamayı `http://localhost:3000` adresinden açın. Next.js 16 geliştirme modunda `127.0.0.1` adresinde istemci kodunu çalıştırmaz; sayfalar görünür ama düğmeler çalışmaz (gerekirse `next.config.ts` içinde `allowedDevOrigins`).

## Testler

`.env.test` dosyasında `DATABASE_URL`, `APP_DATABASE_URL` ve `AUTH_SECRET` olmalı.
İlk ikisi `.env`'dekilerin aynısıdır, yalnızca veritabanı adı `menuce_test` olur.

```bash
npm test
```

Testler gerçek PostgreSQL'e karşı çalışır. Başlarken `menuce_test` veritabanının şemasını
sıfırlayıp migration'ları uygular (yalnızca adı `_test` ile biten veritabanında çalışır).
`menuce_test`, `CREATE_TEST_DB=true` ise Postgres konteyneri ilk açılışta oluşturur.

### Uçtan uca testler (Playwright)

```bash
npm run test:e2e        # başsız koşu
npm run test:e2e:ui     # adım adım izlemek için arayüz
```

Gerçek tarayıcıda ve gerçek sunucuda çalışır:

- Sunucu `next build` + `next start` ile **3100** portunda, ayrı `.next-e2e` klasörüne derlenir;
  çalışan dev sunucusuna (3000) ve dev veritabanına dokunmaz. İlk koşu derleme yüzünden ~1 dk sürer.
- Veritabanı `.env.test`'teki `_test` veritabanıdır; her koşuda sıfırlanıp tohumlanır (`tests/e2e/seed.ts`).
- Tarayıcı makinedeki Google Chrome'dur. Chrome yoksa `npx playwright install chromium` ile kurup
  `E2E_CHANNEL= npm run test:e2e` ile çalıştırın.

Kapsam:

- `landing-seo.spec.ts`: başlık, açıklama, canonical, Open Graph görseli, JSON-LD, SSS, robots.txt, sitemap, manifest.
- `auth.spec.ts`: hatalı şifre, oturumsuz yönlendirme, her rolün kendi ekranına inmesi, garsonun mutfak/kasaya
  girememesi, B restoranının A'nın şube ekranlarını ve canlı olay akışını açamaması.
- `order-flow.spec.ts`: müşteri masadaki QR'dan notlu sipariş verir → garson onaylar → müşteri onayı görür →
  mutfak fişi **sürükleyerek** Hazırlanıyor'a alır, Hazır der → garson "Servis edildi" der → kasa nakit ödemeyi alıp
  hesabı kapatır.

Hata olursa ekran görüntüsü ve iz (trace) `test-results/` altına düşer: `npx playwright show-trace <dosya>`.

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

### QR menü görünümü

Panel → **QR menü görünümü** (`/panel/gorunum`) sayfasında, sağdaki canlı önizlemeyle:

- Logo, kapak görseli, ana ve vurgu rengi
- Tema (açık / koyu / sıcak), ürün düzeni (liste / büyük kart / ızgara), köşeler
- Karşılama yazısı ve Instagram kullanıcı adı
- Kategori görselleri (menü düzenleyicide kategori başlığındaki kutudan da eklenir)

Bu ayarlar restoran genelindedir. Çalışma saatleri, telefon ve Wi-Fi şube ayarlarındaki "QR menüde görünen bilgiler" bölümünden şube bazında girilir; boş bırakılan satır menüde görünmez.

## Mutfak ekranı

`/sube/<şube>/mutfak`: garsonun gönderdiği ve garsonun onayladığı QR siparişleri fiş olarak düşer.
Fiş **Yeni → Hazırlanıyor → Hazır** ilerler (geri alınabilir); 10 dakikayı geçen fiş sarı, 20 dakikayı geçen kırmızı olur.
Hazır fiş garson ekranında "Mutfakta hazır" bölümünde görünür ve ses çalar; garson masaya götürünce "Servis edildi" der.
Personel sayfasında bir kişiye şube bazında **Mutfak** görevi verilir; yönetici her ekranı açabilir.

## Masadan QR siparişi

- Şube ayarlarında **"QR'dan sipariş"** açılır (varsayılan kapalı). Kapalıyken masa QR'ı yalnızca menüyü gösterir.
- Her masanın kendi gizli anahtarı vardır: `/m/<restoran>/<şube>/masa/<anahtar>`. Masa kartları PDF'i ve
  **Şubeler → Masalar → QR** penceresi bu adresi basar. Kart kaybolursa "Kodu yenile" eski kartı geçersiz kılar.
  Eski (şube adresli) basılı kartlar sipariş vermez; siparişe geçerken masa kartlarını yeniden basın.
- Müşteri sepeti gönderir → garson ekranında **"QR siparişleri onay bekliyor"** (sesli uyarı, masa turuncu çerçeveli).
  Garson onaylayınca sipariş kasaya geçer; reddederse açıklaması müşterinin telefonunda görünür.
- Fiyatlar istemciden alınmaz; gönderimde ve onayda menüden yeniden okunur. Masada en fazla 3 bekleyen istek,
  10 dakikada 8 istek; IP başına dakikada 10 gönderim.

## Garson ve kasa

- Garson: `/sube/{şubeId}/garson` → masa planı → masaya dokun → ürünleri sepete ekle → **Kasaya gönder**. Sepet tarayıcıda masa bazında saklanır; bağlantı koparsa aynı istek kimliğiyle tekrar gönderilir, sipariş iki kez yazılmaz. "Stok durumu" ekranından ürün tükendi yapılabilir.
- Kasa: `/sube/{şubeId}/kasa` → açık hesaplar canlı güncellenir (hesap isteyen masalar başta, yeni siparişte vurgu + isteğe bağlı ses). Hesap ekranında parçalı nakit/kart ödeme, para üstü, kalem iptali, indirim, iade, kapatma.
- İptal / indirim / iade yalnızca yöneticide ya da personel ekranında "İptal ve indirim yapabilir" işaretli kasiyerde görünür; hepsi gerekçeyle denetim kaydına yazılır.
- Canlı güncelleme Postgres `LISTEN/NOTIFY` + SSE ile çalışır; Redis gerekmez. Birden çok uygulama kopyası çalıştırılırsa da çalışır (her kopya kendi LISTEN bağlantısını açar). Ters vekil (nginx vb.) arkasında `/api/sube/*/olaylar` için yanıt tamponlamayı kapatın (`X-Accel-Buffering: no` başlığı uygulama tarafından gönderilir).

## Raporlar ve denetim kaydı

- `/panel/raporlar`: tarih aralığı (hazır aralıklar: bugün, dün, son 7/30 gün, bu ay, geçen ay) ve şube filtresi. Ciro, ödeme yöntemleri, saatlik yoğunluk, en çok satanlar, personel bazında satış, iptal/indirim/iade listesi. Her tablonun yanında **CSV** düğmesi (Türkçe Excel'de doğrudan açılır).
- Ciro, kapanan hesapların iade edilmemiş ödemeleridir; gün sınırı İstanbul saatidir.
- `/panel/denetim`: iptal, indirim, iade, fiyat değişikliği, menü kopyalama ve personel işlemleri; kim, ne zaman, hangi gerekçeyle. Kayıtlar uygulamadan değiştirilemez.

## Tanıtım sayfası, giriş ve kayıt

- `/` oturum yoksa tanıtım sayfasını gösterir; oturum açıksa kullanıcıyı kendi ekranına yönlendirir.
- `/giris` ve `/kayit` aynı bölünmüş ekranı kullanır (`src/components/site`). Stiller `site.css` içinde, yalnızca açık tema.
- `/kayit` anında hesap açar: restoran + boş "Ana Menü" + `RESTAURANT_ADMIN` kullanıcı tek transaction'da oluşur (`src/server/services/public/signup.ts`), ardından oturum açılır ve `/panel`'e gidilir.
  Kısa ad (slug) restoran adından türetilir, çakışırsa `-2`, `-3` eklenir. Aynı IP'den saatte en fazla 5 kayıt; bot tuzağı alanı var.
  E-posta doğrulaması yok; hız sınırı bellekte tutulur (tek sunucu varsayımı).

## E-posta (Resend)

Menüce e-postaları [Resend](https://resend.com) ile `bildirim@menuce.wutify.com` adresinden gönderir:

| Ne zaman | Kime | İçerik |
|---|---|---|
| Yeni restoran kaydolunca | Platform sahibi (`MENUCE_NOTIFY_EMAIL`) | Restoran, yönetici, deneme bitişi, platform paneli bağlantısı. Yanıtla → yöneticiye |
| Yeni restoran kaydolunca | Kaydolan yönetici | Hoş geldin, deneme bitiş tarihi, ilk üç adım |
| Tanıtım sayfasındaki iletişim formu (`/#iletisim`) | Platform sahibi | Ad, e-posta, telefon, restoran, mesaj. Yanıtla → gönderene |

Kurulum:

1. Resend'de hesap açın, **Domains → Add domain** ile `menuce.wutify.com` ekleyin (bölge: EU / Frankfurt).
2. Resend'in verdiği DNS kayıtlarını `wutify.com`'un DNS paneline ekleyin: DKIM (`resend._domainkey.menuce` TXT),
   SPF (`send.menuce` MX + TXT), isteğe bağlı DMARC (`_dmarc.menuce` TXT). Doğrulanınca durum **Verified** olur.
3. **API Keys → Create** ile yalnızca "Sending access" yetkili, bu alan adına sınırlı bir anahtar oluşturun.
4. Sunucudaki `.env`'e yazın:
   ```bash
   RESEND_API_KEY="re_..."
   MAIL_FROM="Menüce <bildirim@menuce.wutify.com>"
   MENUCE_NOTIFY_EMAIL="sizin@adresiniz.com"
   PUBLIC_BASE_URL="https://menuce.wutify.com"
   ```

Anahtar yoksa (yerel geliştirme, testler) e-posta gönderilmez, konsola "gönderilmedi" yazılır; kayıt yine çalışır.
Gönderim hatası kaydı ya da siparişi asla bozmaz. Kayıt e-postaları yanıt döndükten sonra (`after()`) gönderilir;
iletişim formu ise gönderimi bekler ve başarısızsa ziyaretçiye "gönderilemedi" der, mesaj kaybolmaz.

## Docker ile çalıştırma

```bash
docker compose up -d --build                         # db → migrate → app (http://localhost:3000)
docker compose run --rm migrate npx prisma db seed   # ilk kurulumda örnek veri (isteğe bağlı)
```

Veritabanı rolleri:
- `POSTGRES_USER` (sahip): migration ve seed.
- `menuce_app` (`APP_DB_PASSWORD`): uygulamanın çalışma anı rolü, RLS'e tabi.
  Postgres konteyneri ilk açılışta oluşturur: `docker/postgres/01-roles.sh`.

## Sunucuya kurulum (üretim)

Tek sunucuda Docker Compose ile çalışır: Postgres, Menüce ve önünde otomatik HTTPS alan Caddy.

**Gerekenler**
- Linux sunucu (ör. Ubuntu 24.04), en az 2 GB RAM, 20 GB disk.
- Docker Engine ve Docker Compose v2.24 veya üstü (`docker compose version`).
- Alan adı: `menu.ornek.com` için sunucunun IP'sini gösteren bir A kaydı.
- Sunucuda 80 ve 443 portları açık (Let's Encrypt doğrulaması 80'i kullanır).

**1. Kodu alın ve ayarları yazın**

```bash
git clone <depo-adresi> menuce && cd menuce
cp .env.example .env
chmod 600 .env
```

`.env` içinde şunları değiştirin (rastgele değer üretmek için `openssl rand -base64 32`):

| Değişken | Üretimde |
|---|---|
| `COMPOSE_FILE` | `docker-compose.yml:docker-compose.prod.yml` (her `docker compose` komutu üretim ekini kullanır) |
| `DOMAIN` | `menu.ornek.com` |
| `AUTH_URL`, `PUBLIC_BASE_URL` | `https://menu.ornek.com` (QR kodlara bu adres yazılır) |
| `POSTGRES_PASSWORD`, `APP_DB_PASSWORD` | iki ayrı, uzun rastgele değer |
| `AUTH_SECRET` | uzun rastgele değer |
| `CREATE_TEST_DB` | `false` |
| `SEED_SAMPLE_DATA` | `false` (örnek restoran eklenmez) |
| `SEED_SUPERADMIN_EMAIL`, `SEED_SUPERADMIN_PASSWORD` | sizin e-postanız ve güçlü bir şifre |

`DATABASE_URL` ve `APP_DATABASE_URL` yalnızca yerel geliştirme içindir; Docker'da kullanılmaz.

**2. Başlatın**

```bash
docker compose up -d --build                         # db → migrate → app → caddy
docker compose run --rm migrate npx prisma db seed   # yalnızca ilk kurulumda: süper yönetici
```

`https://menu.ornek.com/giris` adresinden süper yöneticiyle girin, `/platform` ekranından restoranları ekleyin.
Seed bittikten sonra `.env`'deki `SEED_SUPERADMIN_PASSWORD` satırını silebilirsiniz (şifre veritabanında özetlenmiş hâliyle durur).

Üretim ekinde (`docker-compose.prod.yml`) veritabanı ve uygulama dışarıya port açmaz; yalnızca Caddy 80/443'ü dinler.
Caddy sertifikayı kendisi alır ve yeniler (`deploy/Caddyfile`). Garson/kasa ekranlarının canlı bağlantısı (SSE) Caddy üzerinden tamponlanmadan geçer.
Başka bir ters vekil (nginx vb.) kullanacaksanız `/api/sube/*/olaylar` için tamponlamayı kapatın (`proxy_buffering off;`) ve zaman aşımını uzun tutun.

### Mevcut nginx'li sunucuya kurulum (menuce.wutify.com)

Sunucuda başka siteler nginx ile 80/443'te yayındaysa Caddy kullanılmaz. Menüce Docker'da `127.0.0.1:3010`'da
çalışır, nginx'e ayrı bir site olarak eklenir; diğer sitelerin ayarlarına dokunulmaz.

```bash
cd /home/menuce && git pull
bash scripts/setup-env.sh                              # .env: rastgele şifreler + sorulan bilgiler
docker compose up -d --build                           # db → migrate → app (127.0.0.1:3010)
docker compose run --rm migrate npx prisma db seed     # yalnızca ilk kurulumda: süper yönetici
curl -sI http://127.0.0.1:3010/robots.txt | head -1    # HTTP/1.1 200 OK
```

nginx (önce varsayılan site var mı bakın; `default_server` çıkarsa `00-default-deny.conf`'u eklemeyin):

```bash
grep -Rn "default_server" /etc/nginx/sites-enabled/
cp deploy/nginx/menuce.wutify.com.conf /etc/nginx/sites-available/
ln -s /etc/nginx/sites-available/menuce.wutify.com.conf /etc/nginx/sites-enabled/
cp deploy/nginx/00-default-deny.conf /etc/nginx/sites-available/ &&   ln -s /etc/nginx/sites-available/00-default-deny.conf /etc/nginx/sites-enabled/
nginx -t && systemctl reload nginx                     # test geçmezse reload yapılmaz
certbot --nginx -d menuce.wutify.com --redirect        # SSL + http→https
```

`00-default-deny.conf` tanımı olmayan alan adlarını reddeder; böylece sunucuya yönlenen ama nginx'te tanımı olmayan
bir ad başka bir sitenin içeriğini ya da sertifikasını göstermez. Cloudflare kullanılıyorsa SSL/TLS modu **Full (strict)**
olmalı (Flexible + certbot yönlendirmesi sonsuz döngü yapar).

**Güncelleme**

```bash
scripts/backup.sh          # önce yedek
git pull
docker compose up -d --build   # yeni migration'lar "migrate" serviste otomatik uygulanır
```

**Günlükler ve durum**

```bash
docker compose ps
docker compose logs -f app
docker compose logs caddy      # sertifika sorunları burada görünür
```

## Yedekleme ve geri yükleme

`scripts/backup.sh` iki dosya üretir:
- `menuce-db-<tarih>.dump`: veritabanının tamamı (`pg_dump`, sıkıştırılmış özel biçim). Kiracı izolasyonu (RLS politikaları) ve `menuce_app` yetkileri de içindedir.
- `menuce-uploads-<tarih>.tar.gz`: yüklenen logo ve ürün görselleri.

Döküm doğrulanmadan dosya adını almaz; yarım kalan yedek `.part` uzantısıyla kalır. `BACKUP_KEEP_DAYS` (varsayılan 14) günden eski yedekler silinir.
Yedeklerde müşteri ve personel verisi vardır: dosyalar yalnızca sahibinin okuyabileceği izinle yazılır.

**Her gece otomatik yedek (cron)**

```bash
crontab -e
```

```cron
# Her gece 04:00'te yedek al, 30 gün sakla
0 4 * * * cd /srv/menuce && BACKUP_DIR=/srv/menuce-yedek BACKUP_KEEP_DAYS=30 scripts/backup.sh >> /var/log/menuce-yedek.log 2>&1
```

Yedekleri sunucunun dışına da kopyalayın (sunucu giderse yedek de gider). Örneğin her gece başka bir makineye:

```cron
30 4 * * * rsync -a --delete /srv/menuce-yedek/ yedek@baska-sunucu:/yedek/menuce/
```

**Geri yükleme**

```bash
scripts/restore.sh /srv/menuce-yedek/menuce-db-20261205-040000.dump /srv/menuce-yedek/menuce-uploads-20261205-040000.tar.gz
```

Betik onay ister, uygulamayı durdurur, veritabanını yedekteki hâline getirir (tek işlemde; hata olursa hiçbir şey değişmez), görselleri geri koyar ve uygulamayı başlatır.

- **Yeni sunucuya taşıma:** yeni sunucuda kurulumun 1. adımını yapın (aynı `POSTGRES_USER`, `POSTGRES_DB` ve `APP_DB_PASSWORD` ile), `docker compose up -d --build` çalıştırın, seed çalıştırmadan geri yükleyin.
- **Yedeği denemek** (canlı veriye dokunmadan):

  ```bash
  docker compose exec db sh -c 'createdb -U "$POSTGRES_USER" menuce_deneme'
  RESTORE_DB=menuce_deneme scripts/restore.sh /srv/menuce-yedek/menuce-db-....dump
  docker compose exec db sh -c 'psql -U "$POSTGRES_USER" -d menuce_deneme -c "select count(*) from \"Check\""'
  docker compose exec db sh -c 'dropdb -U "$POSTGRES_USER" menuce_deneme'
  ```

Ayda bir yedeği bu şekilde denemek, yedeğin gerçekten işe yaradığını bilmenin tek yoludur.

## Lisans ve isim hakkı

**© 2026 ayberkk. Tüm hakları saklıdır.** Bu proje açık kaynak değildir.

- Kaynak kod, belgeler ve tasarımlar ayberkk'e aittir. Yazılı izin olmadan kopyalanamaz,
  değiştirilemez, dağıtılamaz, satılamaz ve ticari ya da ticari olmayan herhangi bir amaçla
  kullanılamaz veya hizmet olarak sunulamaz. Depoya erişim, kullanım hakkı vermez.
- **"Menüce" adı ve logosu** ayberkk'e aittir ve lisans kapsamında değildir; izinsiz
  kullanılamaz, taklit edilemez, karıştırılmaya yol açacak biçimde başka bir üründe kullanılamaz.
- Üçüncü taraf bileşenler kendi lisanslarına tabidir: npm paketleri, Geist yazı tipi
  (`assets/fonts/NOTICE.md`), tanıtım sayfası fotoğrafları (Pexels lisansı, `public/landing/README.md`).

Tam metin: [`LICENSE`](LICENSE). `package.json` içinde `"license": "UNLICENSED"` ve `"private": true`
olduğu için paket npm'e yayımlanamaz. İzin ve lisans talepleri için hak sahibiyle iletişime geçin.
