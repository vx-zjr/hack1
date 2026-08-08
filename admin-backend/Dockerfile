FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY tsconfig.json vitest.config.ts ./
COPY src ./src
RUN npm run build

FROM node:24-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production DATA_DIR=/app/data UPLOAD_DIR=/app/data/uploads PORT=8080
RUN groupadd --system app && useradd --system --gid app app && mkdir -p /app/data/uploads && chown -R app:app /app
COPY package*.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=build /app/dist ./dist
USER app
EXPOSE 8080
VOLUME ["/app/data", "/app/data/uploads"]
CMD ["node", "dist/server.js"]
