# Stage 1: Build React + Vite production bundle
FROM node:22-slim AS builder

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .
RUN npm run build

# Stage 2: Unified Full-Stack Real-Time Server (Serves SPA dist/ + REST API + SSE Real-Time Sync)
FROM node:22-slim AS runner

WORKDIR /app
ENV NODE_ENV=production
ENV PORT=80

COPY --from=builder /app/dist ./dist
COPY server ./server

RUN mkdir -p /app/server/data

EXPOSE 80

CMD ["node", "server/index.mjs"]
