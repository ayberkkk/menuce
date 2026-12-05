<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Menüce proje kuralları

- Plan ve kararlar: `docs/PLAN.md`. Arayüz dili Türkçe; kodda/URL'de `menuce` (ü yok).
- Veriye yalnızca `withTenant(ctx, db => …)` ile eriş. `restaurantId` asla istemciden alınmaz.
- `withSystem` RLS'i atlar; yalnızca `src/server/auth`, `src/server/services/platform`, `src/server/services/public`.
- Para her yerde kuruş cinsinden `Int`.
- `withTenant`/`withSystem` içinde `Promise.all` ile paralel sorgu yok: transaction tek bağlantıdır, sorgular sırayla `await` edilir.
- Yeni kiracı tablosu: `restaurantId` + `(id, restaurantId)` benzersizliği + RLS politikası (migration) + `TENANT_MODELS`'e ekle.
- Her yeni servis için "B restoranının kullanıcısı çağırırsa" izolasyon testi yaz. `npm test`, `npx tsc --noEmit`, `npx eslint .` temiz kalmalı.
- Kullanıcı istemeden commit/push yapılmaz.
