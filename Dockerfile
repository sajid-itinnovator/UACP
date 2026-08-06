# Sprint 0: just enough to run root-level npm scripts (migrations) inside
# Compose. Sprint 1+ adds per-service Dockerfiles under services/*/ as those
# services exist; this one stays generic.
FROM node:22-slim

WORKDIR /app

COPY package.json package-lock.json ./
COPY packages ./packages
COPY services ./services
COPY db ./db

RUN npm install

CMD ["npm", "run", "migrate"]
