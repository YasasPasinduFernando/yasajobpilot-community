FROM node:22-alpine AS builder
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV HOST=0.0.0.0
ENV PORT=4173
ENV DATA_DIR=/data
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/server ./server
COPY --from=builder /app/demo ./demo
COPY --from=builder /app/package.json ./package.json
RUN mkdir -p /data && chown -R node:node /app /data
USER node
EXPOSE 4173
VOLUME ["/data"]
CMD ["node", "server/index.mjs"]
