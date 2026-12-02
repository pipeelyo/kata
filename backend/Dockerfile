# Contexto de build: la RAÍZ del monorepo.
#   docker build -f backend/Dockerfile -t kata-api .

# ---- build: instala todo, compila y deja solo las dependencias de producción ----
FROM node:24-alpine AS build
ENV CI=true
RUN corepack enable
WORKDIR /repo
COPY . .
RUN --mount=type=cache,id=pnpm,target=/root/.local/share/pnpm/store \
    pnpm install --frozen-lockfile --filter @repo/api... --filter @repo/web...
RUN pnpm --filter @repo/api... --filter @repo/web... build
# Solo dependencias de producción (sin prisma CLI, vitest, etc.). --ignore-scripts: el cliente
# de Prisma ya está generado y compilado dentro de dist.
RUN pnpm --filter @repo/api deploy --legacy --prod --ignore-scripts /out \
    && cp -r backend/dist /out/dist
# @prisma/client trae como peer el CLI de Prisma (studio, pglite, typescript...): ~250 MB que el
# runtime no usa (el cliente generado solo necesita el adaptador pg). Se quitan y se limpian los enlaces rotos.
RUN cd /out/node_modules/.pnpm \
    && rm -rf prisma@* @prisma+dev@* @prisma+studio-core@* @prisma+config@* @electric-sql* typescript@* \
    && find /out/node_modules -type l ! -exec test -e {} \; -delete

# ---- runtime: imagen pequeña, sin shell de build, usuario sin privilegios ----
FROM node:24-alpine AS runtime
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build --chown=node:node /out/node_modules ./node_modules
COPY --from=build --chown=node:node /out/dist ./dist
COPY --from=build --chown=node:node /out/package.json ./package.json
# El front se sirve desde el mismo origen que la API.
COPY --from=build --chown=node:node /repo/frontend/dist/browser ./public
ENV WEB_ROOT=/app/public
USER node
EXPOSE 8080
# Las migraciones NO corren aquí: las aplica el pipeline (`prisma migrate deploy`) antes de desplegar.
CMD ["node", "dist/main.js"]
