FROM node:24-alpine

ARG APP_VERSION=1.0.0
LABEL io.gitsync.app-version="${APP_VERSION}"
ENV NODE_ENV=production
ENV PORT=8080
ENV APP_VERSION="${APP_VERSION}"

WORKDIR /app
COPY server.mjs ./server.mjs

USER node
EXPOSE 8080

HEALTHCHECK --interval=10s --timeout=3s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:8080/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "server.mjs"]
