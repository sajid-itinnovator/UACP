# Sprint 0: just enough to run root-level npm scripts (migrations) inside
# Compose. Sprint 1+ adds per-service Dockerfiles under services/*/ as those
# services exist; this one stays generic.
FROM node:22-slim

WORKDIR /app

# Copy root package files
COPY package.json package-lock.json ./
# Copy the entire monorepo (we can be more selective, but for now copy all)
COPY packages ./packages
COPY adapters ./adapters
COPY services ./services
COPY console ./console
COPY db ./db
COPY scripts ./scripts
COPY config ./config

# Install all dependencies (including workspaces) - use legacy peer deps to avoid workspace protocol issues
RUN npm install --legacy-peer-deps

# Console is served from its built output (services/*/CMD is overridden per
# service in docker-compose.yml; only the console command actually reads
# from dist/, but building it here keeps the image self-contained).
RUN npm run build --workspace=console

CMD ["npm", "run", "migrate"]
