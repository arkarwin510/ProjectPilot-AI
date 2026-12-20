FROM node:22-alpine AS builder
WORKDIR /app

COPY package.json package-lock.json* tsconfig.base.json ./
COPY packages/shared-types/package.json ./packages/shared-types/
COPY apps/web/package.json ./apps/web/

RUN npm ci --workspace=@projectpilot/shared-types --workspace=@projectpilot/web --include-workspace-root

COPY packages/shared-types ./packages/shared-types
COPY apps/web ./apps/web

RUN npm run build -w @projectpilot/shared-types \
  && npm run build -w @projectpilot/web

FROM nginx:1.27-alpine AS runner
COPY infra/docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/apps/web/dist/web/browser /usr/share/nginx/html
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
