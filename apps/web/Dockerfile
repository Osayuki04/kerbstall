# Plug web (Next.js standalone). Production runs on Vercel; this image is for staging on ECS and local checks.
# Build from the repo root: docker build -f apps/web/Dockerfile -t plug-web .

FROM node:22-alpine AS deps
RUN corepack enable
WORKDIR /repo
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
COPY apps/web/package.json apps/web/
COPY packages packages
RUN pnpm install --frozen-lockfile --filter @plug/web...

FROM deps AS build
COPY apps/web apps/web
ARG NEXT_PUBLIC_API_URL
ARG NEXT_PUBLIC_WEB_URL
ARG NEXT_PUBLIC_AUTH_MODE=supabase
ARG NEXT_PUBLIC_SUPABASE_URL
ARG NEXT_PUBLIC_SUPABASE_ANON_KEY
ARG NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY
ARG NEXT_PUBLIC_SENTRY_DSN
ENV NEXT_TELEMETRY_DISABLED=1
RUN pnpm --filter @plug/web build && mkdir -p apps/web/public

FROM node:22-alpine
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
WORKDIR /app
RUN addgroup -S plug && adduser -S plug -G plug
COPY --from=build --chown=plug:plug /repo/apps/web/.next/standalone ./
COPY --from=build --chown=plug:plug /repo/apps/web/.next/static ./apps/web/.next/static
COPY --from=build --chown=plug:plug /repo/apps/web/public ./apps/web/public
COPY --from=build --chown=plug:plug /repo/apps/web/assets ./apps/web/assets
USER plug
EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=3s --start-period=20s CMD wget -qO- http://127.0.0.1:3000/api/health || exit 1
CMD ["node", "apps/web/server.js"]
