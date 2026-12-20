FROM node:22-alpine AS builder
WORKDIR /app

COPY package.json package-lock.json* tsconfig.base.json ./
COPY packages/shared-types/package.json ./packages/shared-types/
COPY apps/api/package.json ./apps/api/

RUN npm ci --workspace=@projectpilot/shared-types --workspace=@projectpilot/api --include-workspace-root

COPY packages/shared-types ./packages/shared-types
COPY apps/api ./apps/api

RUN npm run build -w @projectpilot/shared-types \
  && npm run prisma:generate -w @projectpilot/api \
  && npm run build -w @projectpilot/api

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production

COPY --from=builder /app/package.json ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/packages/shared-types/package.json ./packages/shared-types/
COPY --from=builder /app/packages/shared-types/dist ./packages/shared-types/dist
COPY --from=builder /app/apps/api/package.json ./apps/api/
COPY --from=builder /app/apps/api/dist ./apps/api/dist
COPY --from=builder /app/apps/api/prisma ./apps/api/prisma

USER node
EXPOSE 3000
CMD ["sh", "-c", "node apps/api/dist/main.js"]
