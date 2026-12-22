FROM node:24-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY client/package.json client/
COPY shared/package.json shared/
COPY server/package.json server/
RUN npm ci
COPY . .
RUN npm run build

FROM caddy:2
COPY --from=build /app/client/dist /srv
COPY deploy/Caddyfile /etc/caddy/Caddyfile
