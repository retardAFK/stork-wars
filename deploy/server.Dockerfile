FROM node:24-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY client/package.json client/
COPY shared/package.json shared/
COPY server/package.json server/
RUN npm ci
COPY . .
RUN npm run build

FROM node:24-slim
COPY --from=build /app/client/dist/server /srv/server
COPY --from=build /app/client/dist/heights /srv/heights
USER node
ENV HOST=0.0.0.0
CMD ["node", "/srv/server/server.mjs"]
