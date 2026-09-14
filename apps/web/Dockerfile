# Build from the repo root (yarn workspace):
#   docker build -f apps/web/Dockerfile -t travel-web .
# (docker-compose sets context: . for this service)

FROM node:20-alpine AS builder
WORKDIR /repo
COPY package.json yarn.lock ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
RUN yarn install --frozen-lockfile --network-timeout 600000
COPY apps/web apps/web
WORKDIR /repo/apps/web
# NEXT_PUBLIC_* is inlined at build time (browser talks to the host-mapped API port).
ARG NEXT_PUBLIC_API_URL=http://localhost:3001/api/v1
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL
RUN yarn build

FROM node:20-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3000
# Next standalone output (monorepo layout: server.js under apps/web/).
COPY --from=builder /repo/apps/web/.next/standalone ./
COPY --from=builder /repo/apps/web/.next/static ./apps/web/.next/static
COPY --from=builder /repo/apps/web/public ./apps/web/public
EXPOSE 3000
CMD ["node", "apps/web/server.js"]
