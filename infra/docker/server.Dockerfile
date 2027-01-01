# infra/docker/server.Dockerfile
# Development container image for the Express/TypeScript API server.
# Built from the monorepo root (see docker-compose.yml) so it can install @echosphere/shared too.

# FROM: selects the base image. node:22-alpine is Node.js 22 LTS on minimal Alpine Linux.
FROM node:22-alpine

# WORKDIR: sets the working directory inside the container (created automatically if missing).
WORKDIR /app

# RUN: executes a shell command while building the image.
# openssl is required by Prisma's query engine binary on Alpine Linux.
RUN apk add --no-cache openssl

# corepack ships with Node.js and activates the exact pnpm version declared in package.json.
RUN corepack enable && corepack prepare pnpm@9.15.4 --activate

# Copy only workspace manifests first so Docker caches the `pnpm install` layer until deps change.
COPY package.json pnpm-workspace.yaml tsconfig.base.json ./
COPY pnpm-lock.yaml* ./
COPY packages/shared/package.json ./packages/shared/
COPY server/package.json ./server/
COPY client/package.json ./client/
COPY media/package.json ./media/

# Install workspace dependencies (including devDependencies like tsx and prisma for local dev).
RUN pnpm install --filter @echosphere/shared... --filter server...

# Copy source files needed to build @echosphere/shared, generate Prisma client, and run the server.
COPY packages/shared ./packages/shared
COPY server ./server

# Build the shared Zod schema package and generate the type-safe Prisma client.
RUN pnpm --filter @echosphere/shared build && pnpm --filter server exec prisma generate

# EXPOSE: documents that the server listens on port 3001 inside the container.
EXPOSE 3001

# CMD: default command run when the container starts.
# Re-runs shared build & prisma generate so bind-mounted changes stay in sync, then starts tsx watch.
# Note: to apply DB migrations in dev, run: docker compose exec server pnpm --filter server prisma:migrate:deploy
CMD ["sh", "-c", "pnpm --filter @echosphere/shared build && pnpm --filter server exec prisma generate && pnpm --filter server dev"]
