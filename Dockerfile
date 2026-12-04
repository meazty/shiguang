# syntax=docker/dockerfile:1

# 拾光 · Gatherlight —— 自托管镜像
# 运行产物来自 Next.js standalone 输出，数据目录固定挂在 /data。

FROM node:24-bookworm-slim AS deps
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm i -g pnpm@11.28.5
COPY package.json pnpm-lock.yaml ./
# 仓库里的 .npmrc 指向 Windows 本地 store，这里不复制，只保留 node-linker。
RUN printf 'node-linker=hoisted\n' > .npmrc \
 && pnpm install --frozen-lockfile

FROM node:24-bookworm-slim AS builder
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm i -g pnpm@11.28.5
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN pnpm build

FROM node:24-bookworm-slim AS runner
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3210 \
    HOSTNAME=0.0.0.0 \
    SHIGUANG_DB=/data/shiguang.db

COPY --from=builder --chown=node:node /app/.next/standalone ./
COPY --from=builder --chown=node:node /app/.next/static ./.next/static
COPY --from=builder --chown=node:node /app/public ./public
# 安装向导在 PostgreSQL 模式下读取 db/postgres/schema.sql
COPY --from=builder --chown=node:node /app/db ./db
RUN mkdir -p /data && chown node:node /data

USER node
VOLUME ["/data"]
EXPOSE 3210

HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3210)+'/api/health').then((r)=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

# HOSTNAME 会被 Docker 在运行期覆盖为容器 ID，compose 里显式传 0.0.0.0；
# 直接 docker run 时请加 -e HOSTNAME=0.0.0.0。
CMD ["node", "server.js"]
