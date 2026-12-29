# Built and started by the CI job "docker". It has not run on the development PC, which has no Docker.
# The base image is fixed by digest, so the same commit always gives the same system packages. Renew it monthly.
FROM node:24-bookworm-slim@sha256:57701ab7c5e907b8a28c043c4ae5dad66156fc2016bc05602f07d688cf2c0202 AS base
WORKDIR /app
COPY package.json package-lock.json ./

FROM base AS build
# Before npm ci: Prisma downloads the engine that fits the OpenSSL it finds, and the "migrate" job has no internet to fetch another.
RUN apt-get update && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/*
RUN npm ci --no-fund
COPY prisma ./prisma
COPY prisma.config.ts tsconfig.json tsconfig.build.json ./
COPY src ./src
RUN npm run build

# One-off job: applies migrations and prepares the queues with the migration role, then exits.
FROM build AS migrate
USER node
CMD ["sh", "-c", "node node_modules/prisma/build/index.js migrate deploy && exec node dist/jobs/install-cli.js"]

FROM base AS packages
# "optional" too: otherwise the Prisma command line and its tools come along as optional peers.
RUN npm ci --omit=dev --omit=optional --ignore-scripts --no-fund

FROM node:24-bookworm-slim@sha256:57701ab7c5e907b8a28c043c4ae5dad66156fc2016bc05602f07d688cf2c0202 AS runtime
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3100
WORKDIR /app
# Package managers are not needed at run time and only add things to patch.
RUN rm -rf /usr/local/lib/node_modules /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack /opt/yarn* /usr/local/bin/yarn*
COPY package.json ./
COPY --from=packages /app/node_modules ./node_modules
# The native part of sharp is an optional package, which the stage above leaves out. Loading it once proves that it fits this system.
COPY --from=build /app/node_modules/@img ./node_modules/@img
RUN ["node", "-e", "require('sharp')({create:{width:9,height:9,channels:3,background:'#fff'}}).webp().toBuffer().then(b=>{if(!b.length)process.exit(1)})"]
COPY --from=build /app/dist ./dist
USER node
EXPOSE 3100
HEALTHCHECK --interval=15s --timeout=4s --start-period=15s CMD ["node", "-e", "fetch('http://127.0.0.1:3100/health/ready').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]
CMD ["node", "dist/main.js"]
