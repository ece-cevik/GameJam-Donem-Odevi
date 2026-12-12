# syntax=docker/dockerfile:1
# Tek imaj: web sunucusu, worker ve migration aynı imajdan farklı komutlarla çalışır.
FROM node:22-bookworm-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

FROM deps AS build
COPY . .
# Derleme sırasında gerçek gizli bilgi gerekmez; yalnızca şema doğrulaması için geçici değerler
RUN DATABASE_URL="postgresql://build:build@localhost:5432/build" \
    AUTH_SECRET="build-only-placeholder-build-only-placeholder" \
    APP_URL="http://localhost:3000" \
    npm run build \
 && npm prune --omit=dev --no-audit --no-fund

FROM node:22-bookworm-slim AS runtime
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0 STORAGE_DIR=/data/storage
WORKDIR /app
RUN mkdir -p /data/storage && chown -R node:node /data
COPY --from=build --chown=node:node /app /app
USER node
EXPOSE 3000
# Sinyal yönetimi için compose dosyasında init: true kullanılır
CMD ["npm", "start"]
