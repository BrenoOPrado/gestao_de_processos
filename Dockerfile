FROM node:20-bookworm-slim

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
ENV DATABASE_URL=postgresql://ascendra:ascendra@postgres:5432/ascendra

EXPOSE 4000
VOLUME ["/data"]

CMD ["node", "backend/dist/server.js"]
