FROM node:20-slim AS build
WORKDIR /app
ARG SERVICE_PATH=adl-brain
COPY libs ./libs
COPY ${SERVICE_PATH}/package*.json ./
RUN npm install --legacy-peer-deps
COPY ${SERVICE_PATH}/tsconfig.json ./tsconfig.json
COPY ${SERVICE_PATH}/src ./src
COPY ${SERVICE_PATH}/tests ./tests
RUN npm run build

FROM node:20-slim
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app/package*.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY --from=build /app/libs ./libs
COPY --from=build /app/tests ./tests
EXPOSE 4001
CMD ["node", "dist/src/index.js"]
