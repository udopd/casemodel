# Stage 1: Build deterministic static export on Node 24 LTS
FROM node:24-alpine AS builder
WORKDIR /app

COPY package.json package-lock.json .nvmrc ./
RUN npm ci

COPY . .
RUN npm run build

# Stage 2: Minimal static runtime on nginx:alpine
FROM nginx:alpine AS runtime

COPY deploy/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/out /usr/share/nginx/html

EXPOSE 80
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1/ || exit 1
