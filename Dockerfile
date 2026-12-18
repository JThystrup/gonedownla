FROM node:24-alpine
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1 NODE_ENV=production HOSTNAME=0.0.0.0
# Every page reads the database at request time, so the build doesn't need it.
RUN pnpm build
EXPOSE 3000
# The poller only runs when ENABLE_POLLER=1 (it exits straight away otherwise).
CMD ["sh", "-c", "node scripts/poller.mjs & exec pnpm start"]
