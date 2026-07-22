FROM node:20-alpine AS build
WORKDIR /app
COPY package.json package-lock.json* ./
COPY packages/shared ./packages/shared
COPY packages/insurer-dashboard ./packages/insurer-dashboard
WORKDIR /app/packages/shared
RUN npm install && npm run build
WORKDIR /app/packages/insurer-dashboard
RUN npm install && npm run build

FROM node:20-alpine
WORKDIR /app
RUN npm install -g serve
COPY --from=build /app/packages/insurer-dashboard/dist ./dist
EXPOSE 5173
CMD ["serve", "-s", "dist", "-l", "5173"]
