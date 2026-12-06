# Stage 1: Build React + Vite production bundle (Debian slim avoids musl native binary issues with Vite 8 / Tailwind v4)
FROM node:22-slim AS builder

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .
RUN npm run build

# Stage 2: Serve static files with Nginx (auto-binds to $PORT for Render/Railway/Cloud, defaults to 80 for local Docker)
FROM nginx:alpine AS runner

ENV PORT=80
ENV NGINX_ENVSUBST_FILTER=^PORT$
COPY nginx.conf /etc/nginx/templates/default.conf.template
COPY --from=builder /app/dist /usr/share/nginx/html

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
