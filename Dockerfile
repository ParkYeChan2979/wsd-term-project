# ---------- 1단계: 화면(React) 빌드 ----------
FROM node:22-slim AS web-build
WORKDIR /app/web
COPY web/package.json web/package-lock.json ./
RUN npm ci
COPY web/ ./
RUN npm run build

# ---------- 2단계: 서버 빌드 ----------
FROM node:22-slim AS server-build
WORKDIR /app/server
RUN apt-get update -y && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/*
COPY server/package.json server/package-lock.json ./
RUN npm ci
COPY server/ ./
RUN npx prisma generate && npm run build && npm prune --omit=dev

# ---------- 3단계: 실행 이미지 ----------
FROM node:22-slim AS runtime
WORKDIR /app/server
RUN apt-get update -y && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/*
ENV NODE_ENV=production
COPY --from=server-build /app/server/node_modules ./node_modules
COPY --from=server-build /app/server/dist ./dist
COPY --from=server-build /app/server/prisma ./prisma
COPY --from=server-build /app/server/package.json ./package.json
COPY --from=web-build /app/web/dist /app/web/dist
USER node
EXPOSE 3000
# 시작할 때마다 아직 적용되지 않은 마이그레이션을 적용한 뒤 서버를 실행한다.
CMD ["sh", "-c", "./node_modules/.bin/prisma migrate deploy && node dist/server.js"]
