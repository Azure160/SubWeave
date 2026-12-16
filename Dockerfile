# syntax=docker/dockerfile:1.7
ARG NODE_IMAGE=node:24-bookworm-slim
FROM ${NODE_IMAGE} AS build

ENV PNPM_HOME=/pnpm
ENV PATH=$PNPM_HOME:$PATH
RUN corepack enable
WORKDIR /app

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps ./apps
COPY packages ./packages
COPY tsconfig.base.json tsconfig.eslint.json tsconfig.json vitest.config.ts eslint.config.mjs .prettierrc.json ./
RUN --mount=type=cache,id=subweave-pnpm,target=/pnpm/store pnpm install --frozen-lockfile
RUN pnpm build
RUN pnpm deploy --filter @subweave/cli --prod /runtime/cli
RUN pnpm deploy --filter @subweave/control --prod /runtime/control

FROM ${NODE_IMAGE} AS runtime

ENV NODE_ENV=production
LABEL org.opencontainers.image.source="https://github.com/Azure160/SubWeave" \
  org.opencontainers.image.description="SubWeave 代理订阅编排与发布系统" \
  org.opencontainers.image.licenses="MIT"
RUN groupadd --system --gid 10001 subweave \
  && useradd --system --uid 10001 --gid subweave --home-dir /app subweave
WORKDIR /app
COPY --from=build --chown=subweave:subweave /runtime/cli ./cli
COPY --from=build --chown=subweave:subweave /runtime/control ./control
RUN mkdir /data /config && chown subweave:subweave /data /config
USER subweave

EXPOSE 8787
VOLUME ["/data", "/config"]
HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:8787/healthz').then(r=>{if(!r.ok)process.exit(1)}).catch(()=>process.exit(1))"]
ENTRYPOINT ["node"]
CMD ["control/dist/all-main.js", "--config-dir", "/config", "--data-dir", "/data", "--host", "0.0.0.0", "--port", "8787"]
