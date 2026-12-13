# Imagem só da API; o front (dist/) é servido pelo nginx da VPS.
FROM node:24-alpine
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY server.ts ./
COPY src ./src
CMD ["node", "server.ts"]
