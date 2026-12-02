# Contexto de build: la RAÍZ del monorepo.
#   docker build -f apps/api/Dockerfile -t kata-api .

# ---- build: instala todo, compila y deja solo las dependencias de producción ----
FROM node:25-alpine AS build
ENV CI=true
RUN corepack enable
WORKDIR /repo
COPY . .
RUN --mount=type=cache,id=pnpm,target=/root/.local/share/pnpm/store \
    pnpm install --frozen-lockfile --filter @repo/api...
RUN pnpm --filter @repo/api... build
# Solo dependencias de producción (sin prisma CLI, vitest, etc.). --ignore-scripts: el cliente
# de Prisma ya está generado y compilado dentro de dist.
RUN pnpm --filter @repo/api deploy --legacy --prod --ignore-scripts /out \
    && cp -r apps/api/dist /out/dist
# @prisma/client trae como peer el CLI de Prisma (studio, pglite, typescript...): ~250 MB que el
# runtime no usa (el cliente generado solo necesita el adaptador pg). Se quitan y se limpian los enlaces rotos.
RUN cd /out/node_modules/.pnpm \
    && rm -rf prisma@* @prisma+dev@* @prisma+studio-core@* @prisma+config@* @electric-sql* typescript@* \
    && find /out/node_modules -type l ! -exec test -e {} \; -delete

# ---- runtime: imagen pequeña, sin shell de build, usuario sin privilegios ----
FROM node:25-alpine AS runtime
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build --chown=node:node /out/node_modules ./node_modules
COPY --from=build --chown=node:node /out/dist ./dist
COPY --from=build --chown=node:node /out/package.json ./package.json
USER node
EXPOSE 8080
# Las migraciones NO corren aquí: las aplica el pipeline (`prisma migrate deploy`) antes de desplegar.
CMD ["node", "dist/main.js"]
