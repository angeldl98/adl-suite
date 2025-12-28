FROM node:20-slim AS build
WORKDIR /app
# Build shared contracts first
COPY packages/trading-contracts/package*.json ./packages/trading-contracts/
WORKDIR /app/packages/trading-contracts
RUN npm install --legacy-peer-deps
COPY packages/trading-contracts/tsconfig.json ./tsconfig.json
COPY packages/trading-contracts/src ./src
RUN npm run build

# Build broker-alpaca
WORKDIR /app
COPY packages/trading-contracts ./packages/trading-contracts
COPY engines/broker-alpaca/package*.json ./engines/broker-alpaca/
WORKDIR /app/engines/broker-alpaca
RUN npm install --legacy-peer-deps
COPY engines/broker-alpaca/tsconfig.json ./tsconfig.json
COPY engines/broker-alpaca/src ./src
COPY engines/broker-alpaca/migrations ./migrations
RUN npm run build

FROM node:20-slim
WORKDIR /app/engines/broker-alpaca
ENV NODE_ENV=production
COPY --from=build /app/engines/broker-alpaca/package*.json ./
COPY --from=build /app/engines/broker-alpaca/node_modules ./node_modules
COPY --from=build /app/engines/broker-alpaca/dist ./dist
COPY --from=build /app/engines/broker-alpaca/migrations ./migrations
# include built contracts at shared path
COPY --from=build /app/packages/trading-contracts /app/packages/trading-contracts
EXPOSE 4316
CMD ["node", "dist/src/index.js"]

