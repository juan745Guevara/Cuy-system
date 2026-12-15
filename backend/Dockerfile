# API de Cuy-System (NestJS + Prisma). Se construye una vez; `docker compose up` reutiliza la imagen.

# --- Compilación -----------------------------------------------------------------
FROM node:24-alpine AS build
WORKDIR /app
RUN apk add --no-cache openssl
COPY package.json package-lock.json ./
COPY prisma ./prisma
RUN npm ci
COPY tsconfig.json tsconfig.scripts.json nest-cli.json ./
COPY src ./src
COPY scripts ./scripts
RUN npm run build && npm run build:scripts \
 && npm prune --omit=dev

# --- Ejecución -------------------------------------------------------------------
FROM node:24-alpine
WORKDIR /app
# openssl para Prisma; pg_dump y pg_restore para el respaldo programado.
RUN apk add --no-cache openssl postgresql17-client \
 && mkdir -p /app/backups && chown node:node /app/backups
ENV NODE_ENV=production
COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/dist ./dist
COPY --from=build --chown=node:node /app/dist-scripts/scripts ./dist-scripts/scripts
COPY --chown=node:node package.json ./
COPY --chown=node:node database ./database
COPY --chown=node:node docker-entrypoint.sh ./
USER node
EXPOSE 3001
HEALTHCHECK --interval=10s --timeout=5s --start-period=30s --retries=5 \
  CMD wget -qO- http://127.0.0.1:${PORT:-3001}/api/health >/dev/null || exit 1
CMD ["sh", "docker-entrypoint.sh"]
