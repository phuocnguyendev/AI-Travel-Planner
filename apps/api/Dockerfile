# Build from the repo root so the yarn workspace resolves:
#   docker build -f apps/api/Dockerfile -t travel-api .
# (docker-compose sets context: . for this service)

FROM node:20-alpine AS builder
WORKDIR /repo
# Prisma engines on Alpine cần OpenSSL 3 + libc6-compat.
RUN apk add --no-cache openssl libc6-compat
# Install workspace deps using the root lockfile (needs every workspace manifest).
COPY package.json yarn.lock ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
RUN yarn install --frozen-lockfile --network-timeout 600000
# Build the API (prisma generate downloads its engine here — build needs network).
COPY apps/api apps/api
WORKDIR /repo/apps/api
RUN yarn prisma generate && yarn build

FROM node:20-alpine AS runner
WORKDIR /repo
RUN apk add --no-cache openssl libc6-compat
ENV NODE_ENV=production
COPY --from=builder /repo/node_modules ./node_modules
COPY --from=builder /repo/apps/api ./apps/api
WORKDIR /repo/apps/api
EXPOSE 3001
# Dự án dùng `db push` (không có migration files) → đồng bộ schema rồi chạy server.
CMD ["sh", "-c", "yarn prisma db push --skip-generate && node dist/main"]
