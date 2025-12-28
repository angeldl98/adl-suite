FROM node:20-slim AS build
WORKDIR /app
# Build contracts
COPY packages/trading-contracts/package*.json ./packages/trading-contracts/
WORKDIR /app/packages/trading-contracts
RUN npm install --legacy-peer-deps
COPY packages/trading-contracts/tsconfig.json ./tsconfig.json
COPY packages/trading-contracts/src ./src
RUN npm run build

# Build auto-trader
WORKDIR /app
COPY packages/trading-contracts ./packages/trading-contracts
COPY engines/auto-trader/package*.json ./engines/auto-trader/
WORKDIR /app/engines/auto-trader
RUN npm install --legacy-peer-deps
COPY engines/auto-trader/tsconfig.json ./tsconfig.json
COPY engines/auto-trader/src ./src
COPY engines/auto-trader/migrations ./migrations
RUN npm run build

FROM node:20-slim
WORKDIR /app/engines/auto-trader
ENV NODE_ENV=production
COPY --from=build /app/engines/auto-trader/package*.json ./
COPY --from=build /app/engines/auto-trader/node_modules ./node_modules
COPY --from=build /app/engines/auto-trader/dist ./dist
COPY --from=build /app/engines/auto-trader/migrations ./migrations
COPY --from=build /app/packages/trading-contracts /app/packages/trading-contracts
EXPOSE 4320
CMD ["node", "dist/src/index.js"]

