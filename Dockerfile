# One image, two processes: the web app (default command) and the realtime service (`npm run realtime`).
FROM node:24-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM deps AS build
COPY . .
# NEXT_PUBLIC_* values are baked into the browser bundle, so they are needed at build time.
ARG NEXT_PUBLIC_APP_URL
ARG NEXT_PUBLIC_SOCKET_URL
ARG NEXT_PUBLIC_APP_NAME="Smart Cafe"
ARG NEXT_PUBLIC_RAZORPAY_KEY_ID=""
RUN npm run build

FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build --chown=node:node /app ./
RUN mkdir -p storage && chown node:node storage
USER node
EXPOSE 3000 4000
CMD ["npx", "next", "start", "-p", "3000"]
