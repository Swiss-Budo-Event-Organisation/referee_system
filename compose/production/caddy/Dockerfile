# Caddy serving the built frontend.
# Build context: ./frontend, plus the Caddyfile from the "caddy" context.
FROM node:25-alpine AS build

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .

# Empty: the API is on the same domain, so requests go to /api/...
# docker-compose.production.yml sets it to https://API_DOMAIN when the API
# has a domain of its own.
ARG VITE_API_URL=""
ENV VITE_API_URL=$VITE_API_URL
RUN npm run build


FROM caddy:2-alpine

COPY --from=caddy Caddyfile /etc/caddy/Caddyfile
COPY --from=build /app/dist /srv
