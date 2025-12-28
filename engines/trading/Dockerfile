FROM node:20-slim AS build
WORKDIR /app
# Build shared contracts first
COPY packages/trading-contracts/package*.json ./packages/trading-contracts/
WORKDIR /app/packages/trading-contracts
RUN npm install --legacy-peer-deps
COPY packages/trading-contracts/tsconfig.json ./tsconfig.json
COPY packages/trading-contracts/src ./src
RUN npm run build

# Build engine-trading
WORKDIR /app
COPY packages/trading-contracts ./packages/trading-contracts
COPY engines/trading/package*.json ./engines/trading/
WORKDIR /app/engines/trading
RUN npm install --legacy-peer-deps
COPY engines/trading/tsconfig.json ./tsconfig.json
COPY engines/trading/src ./src
COPY engines/trading/migrations ./migrations
RUN npm run build

FROM node:20-slim
WORKDIR /app/engines/trading
ENV NODE_ENV=production
COPY --from=build /app/engines/trading/package*.json ./
COPY --from=build /app/engines/trading/node_modules ./node_modules
COPY --from=build /app/engines/trading/dist ./dist
COPY --from=build /app/engines/trading/migrations ./migrations
COPY --from=build /app/packages/trading-contracts /app/packages/trading-contracts
EXPOSE 4101
CMD ["node", "dist/src/index.js"]
