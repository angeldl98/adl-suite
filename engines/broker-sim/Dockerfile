FROM node:20-slim AS build
WORKDIR /app
COPY packages/trading-contracts ./packages/trading-contracts
COPY engines/broker-sim/package*.json ./engines/broker-sim/
WORKDIR /app/engines/broker-sim
RUN npm install --legacy-peer-deps
COPY engines/broker-sim/tsconfig.json ./tsconfig.json
COPY engines/broker-sim/src ./src
RUN npm run build

FROM node:20-slim
WORKDIR /app/engines/broker-sim
ENV NODE_ENV=production
COPY --from=build /app/engines/broker-sim/package*.json ./
COPY --from=build /app/engines/broker-sim/node_modules ./node_modules
COPY --from=build /app/engines/broker-sim/dist ./dist
EXPOSE 4314
CMD ["node", "dist/src/index.js"]

