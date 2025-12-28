FROM node:20-slim AS build
WORKDIR /app
# Build shared contracts first
COPY packages/trading-contracts/package*.json ./packages/trading-contracts/
WORKDIR /app/packages/trading-contracts
RUN npm install --legacy-peer-deps
COPY packages/trading-contracts/tsconfig.json ./tsconfig.json
COPY packages/trading-contracts/src ./src
RUN npm run build

# Build reconciler
WORKDIR /app
COPY packages/trading-contracts ./packages/trading-contracts
COPY engines/reconciler/package*.json ./engines/reconciler/
WORKDIR /app/engines/reconciler
RUN npm install --legacy-peer-deps
COPY engines/reconciler/tsconfig.json ./tsconfig.json
COPY engines/reconciler/src ./src
RUN npm run build

FROM node:20-slim
WORKDIR /app/engines/reconciler
ENV NODE_ENV=production
COPY --from=build /app/engines/reconciler/package*.json ./
COPY --from=build /app/engines/reconciler/node_modules ./node_modules
COPY --from=build /app/engines/reconciler/dist ./dist
# include built contracts at shared path
COPY --from=build /app/packages/trading-contracts /app/packages/trading-contracts
EXPOSE 4315
CMD ["node", "dist/src/index.js"]

