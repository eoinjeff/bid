FROM node:20-alpine AS build
WORKDIR /app
COPY package.json package-lock.json* ./
COPY packages/shared ./packages/shared
COPY packages/pod-service ./packages/pod-service
WORKDIR /app/packages/shared
RUN npm install && npm run build
WORKDIR /app/packages/pod-service
RUN npm install && npm run build

FROM node:20-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app/packages/shared ./packages/shared
COPY --from=build /app/packages/pod-service/dist ./dist
COPY --from=build /app/packages/pod-service/package.json ./package.json
COPY --from=build /app/packages/pod-service/node_modules ./node_modules
EXPOSE 3001
CMD ["node", "dist/server.js"]
