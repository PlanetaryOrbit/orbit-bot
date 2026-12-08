# syntax=docker/dockerfile:1

FROM oven/bun:latest AS base
WORKDIR /app

FROM base AS deps
COPY package.json bun.lock* ./
RUN bun install --frozen-lockfile

FROM base AS runtime
ENV NODE_ENV=production
ENV DATABASE_PATH=/data/orbit-bot.db

COPY --from=deps /app/node_modules ./node_modules
COPY . .

RUN mkdir -p /data && chown -R bun:bun /data /app

USER bun

CMD ["bun", "run", "start"]
