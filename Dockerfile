# syntax=docker/dockerfile:1

# ── Bağımlılıklar ───────────────────────────────────────────────
FROM node:24-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
# postinstall (prisma generate) şema henüz kopyalanmadığı için builder'da ayrıca çalışır
RUN npm ci --ignore-scripts

# ── Derleme ─────────────────────────────────────────────────────
FROM node:24-alpine AS builder
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
# prisma.config.ts DATABASE_URL ister; generate/build sırasında bağlantı kurulmaz
ENV DATABASE_URL=postgresql://build:build@localhost:5432/build
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npx prisma generate && npm run build

# ── Migration (ve isteğe bağlı seed) ────────────────────────────
# docker compose'daki "migrate" servisi: prisma migrate deploy çalıştırıp çıkar.
FROM builder AS migrator
ENV PRISMA_HIDE_UPDATE_MESSAGE=1
CMD ["npx", "prisma", "migrate", "deploy"]

# ── Çalışma ─────────────────────────────────────────────────────
FROM node:24-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0
RUN addgroup -S -g 1001 nodejs && adduser -S -u 1001 -G nodejs nextjs \
 && mkdir -p /data/uploads && chown -R nextjs:nodejs /data
COPY --from=builder --chown=nextjs:nodejs /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
USER nextjs
EXPOSE 3000
CMD ["node", "server.js"]
