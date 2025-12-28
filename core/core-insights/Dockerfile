FROM node:20-slim AS build
WORKDIR /app
ARG SERVICE_PATH=core/core-insights
COPY libs ./libs
COPY ${SERVICE_PATH}/package*.json ./
RUN npm install --legacy-peer-deps
COPY ${SERVICE_PATH}/tsconfig.json ./tsconfig.json
COPY ${SERVICE_PATH}/src ./src
RUN npm run build

FROM node:20-slim
WORKDIR /app
ENV NODE_ENV=production
RUN apt-get update && apt-get install -y curl && rm -rf /var/lib/apt/lists/*
COPY --from=build /app/package*.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY --from=build /app/libs ./libs
VOLUME ["/opt/adl-suite/logs/observability"]
EXPOSE 4314
CMD ["node", "dist/src/index.js"]
