FROM node:20-alpine AS build
WORKDIR /app
COPY package.json package-lock.json* ./
COPY packages/api-gateway ./packages/api-gateway
WORKDIR /app/packages/api-gateway
RUN npm install && npm run build

FROM node:20-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app/packages/api-gateway/dist ./dist
COPY --from=build /app/packages/api-gateway/package.json ./package.json
COPY --from=build /app/packages/api-gateway/node_modules ./node_modules
EXPOSE 4000
CMD ["node", "dist/server.js"]
