FROM node:20-slim AS build
WORKDIR /app
ARG SERVICE_PATH=engines/phonefarm
COPY libs ./libs
COPY ${SERVICE_PATH}/package*.json ./
RUN npm install --legacy-peer-deps
COPY ${SERVICE_PATH}/tsconfig.json ./tsconfig.json
COPY ${SERVICE_PATH}/src ./src
COPY agent ./agent
RUN npm run build

FROM node:20-slim
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app/package*.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY --from=build /app/libs ./libs
COPY --from=build /app/agent ./agent
EXPOSE 4109
CMD ["node", "dist/src/index.js"]
