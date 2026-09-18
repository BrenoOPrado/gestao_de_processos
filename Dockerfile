FROM node:20-bookworm-slim

RUN apt-get update \
  && apt-get install -y --no-install-recommends python3 make g++ \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY package.json package-lock.json ./
COPY shared/package.json shared/
COPY backend/package.json backend/
COPY mobile/package.json mobile/

RUN npm ci

COPY shared ./shared
COPY backend ./backend
COPY mock ./mock

RUN npm --workspace @ascendra/backend run build

ENV NODE_ENV=production
ENV PORT=4000
ENV DATABASE_PATH=/data/ascendra.sqlite

EXPOSE 4000
VOLUME ["/data"]

CMD ["node", "backend/dist/server.js"]
