# Multi-stage Dockerfile for CTHR using bun for fast, deterministic builds and node:20-alpine for lightweight runtime

FROM oven/bun:1-alpine AS builder
WORKDIR /app

# Copy dependency manifests
COPY package.json bun.lock ./

# Deterministic install using frozen bun lockfile
RUN bun install --frozen-lockfile

# Copy source files
COPY . .

# Build arguments for versioning
ARG COMMIT_SHA
ARG BUILD_ID
ENV COMMIT_SHA=${COMMIT_SHA}
ENV BUILD_ID=${BUILD_ID}

# Generate assets, bundle frontend and compile server.ts to dist/server.cjs
RUN bun run build

# Runtime image
FROM node:20-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3000

# Copy built application and runtime dependencies
COPY package.json ./
COPY metadata.json ./
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/scripts ./scripts

EXPOSE 3000

CMD ["node", "dist/server.cjs"]
