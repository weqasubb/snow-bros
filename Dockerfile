FROM node:20-alpine
WORKDIR /app
COPY package.json ./
COPY shared ./shared
COPY server ./server
COPY public ./public
ENV PORT=8080
EXPOSE 8080
CMD ["node", "server/index.js"]
