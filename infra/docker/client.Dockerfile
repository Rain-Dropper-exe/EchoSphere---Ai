# infra/docker/client.Dockerfile
# Development container image for the React + Vite frontend.
# Built from the monorepo root so it can resolve the workspace package @echosphere/shared.

# node:22-alpine gives us Node.js 22 LTS with a small image footprint.
FROM node:22-alpine

# All paths below are relative to /app inside the container.
WORKDIR /app

# Enable pnpm via Node's built-in corepack manager.
RUN corepack enable && corepack prepare pnpm@9.15.4 --activate

# Copy workspace manifests first for Docker layer caching (only reinstall when package files change).
COPY package.json pnpm-workspace.yaml tsconfig.base.json ./
COPY pnpm-lock.yaml* ./
COPY packages/shared/package.json ./packages/shared/
COPY client/package.json ./client/
COPY server/package.json ./server/
COPY media/package.json ./media/

# Install dependencies for @echosphere/shared and client.
RUN pnpm install --filter @echosphere/shared... --filter client...

# Copy shared schemas and client source files.
COPY packages/shared ./packages/shared
COPY client ./client

# Build @echosphere/shared so client can import its compiled ESM entry and types.
RUN pnpm --filter @echosphere/shared build

# Document that Vite's dev server listens on port 5173 inside the container.
EXPOSE 5173

# Bind to 0.0.0.0 (not localhost) so Docker can forward host traffic into the container.
# Rebuild @echosphere/shared on startup so bind-mounted changes in packages/shared/src stay in sync.
CMD ["sh", "-c", "pnpm --filter @echosphere/shared build && pnpm --filter client dev -- --host 0.0.0.0 --port 5173"]
