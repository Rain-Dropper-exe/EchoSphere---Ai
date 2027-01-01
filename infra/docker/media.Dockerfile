# infra/docker/media.Dockerfile
# Builds and runs the standalone mediasoup SFU media service (V7) in development.
# We use node:22-bookworm-slim (Debian) instead of Alpine because mediasoup compiles
# a native C++ worker binary (libwebrtc + libuv) that links smoothly against glibc.

FROM node:22-bookworm-slim

# python3, make, and g++ are required by mediasoup's postinstall script to build its
# C++ worker binary when no prebuilt binary matches the container architecture.
# ca-certificates allows HTTPS downloads during npm/pnpm install.
RUN apt-get update && apt-get install -y --no-install-recommends \
    python3 \
    make \
    g++ \
    ca-certificates \
  && rm -rf /var/lib/apt/lists/*

# Enable pnpm via Corepack so the container uses the same package manager version as the repo.
RUN corepack enable && corepack prepare pnpm@9.15.4 --activate

WORKDIR /app

# Copy workspace manifests first so Docker caches the dependency layer between code edits.
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml tsconfig.base.json ./
COPY packages/shared/package.json ./packages/shared/
COPY media/package.json ./media/

# Install dependencies needed by @echosphere/shared and the media service.
RUN pnpm install --filter @echosphere/shared... --filter media...

# Copy shared contract and media source code.
COPY packages/shared ./packages/shared
COPY media ./media

# Build @echosphere/shared so media can import runtime Zod schemas if needed.
RUN pnpm --filter @echosphere/shared build

# Internal HTTP signaling control port (not exposed to browsers; server talks to media:4000).
EXPOSE 4000
# UDP port range used by WebRTC media transports (ICE/DTLS/SRTP).
EXPOSE 40000-40100/udp

CMD ["pnpm", "--filter", "media", "dev"]
