FROM node:24-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:24-alpine
WORKDIR /app
COPY --from=build /app/dist ./dist
COPY *.mjs ./
RUN mkdir data && chown node:node data
USER node
ENV HOST=0.0.0.0
EXPOSE 3000
CMD ["node","server.mjs"]
