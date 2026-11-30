# SOCH: build the static app, then serve it (plus the optional Gemini proxy) with a tiny Node server.
# No keys are needed: without GEMINI_API_KEY the app runs in Demo mode.

# ---- build ----
FROM node:24-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build

# ---- run ----
FROM node:24-slim
WORKDIR /app
ENV NODE_ENV=production \
    PORT=3000
COPY --from=build /app/dist ./dist
COPY server/serve.ts server/geminiProxy.ts ./server/
EXPOSE 3000
USER node
CMD ["node", "server/serve.ts"]
