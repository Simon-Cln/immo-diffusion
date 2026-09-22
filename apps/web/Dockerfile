FROM node:22-alpine
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-workspace.yaml ./
COPY apps/web/package.json apps/web/package.json
RUN pnpm install --filter @perspective/web... --frozen-lockfile=false
COPY . .
RUN pnpm --filter @perspective/web build
ENV NODE_ENV=production
EXPOSE 3000
CMD ["pnpm", "--filter", "@perspective/web", "start"]
