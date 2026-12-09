FROM node:slim AS build
WORKDIR /app
COPY package*.json tsconfig.json ./
COPY src ./src
RUN npm ci && npm run build

FROM node:slim
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=build /app/dist ./dist
# No EXPOSE: this is a stdio MCP server, it listens on no port.
USER node
CMD ["node", "/app/dist/src/index.js"]
