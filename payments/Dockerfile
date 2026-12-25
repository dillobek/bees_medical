FROM node:20-alpine
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3000
# API_URL va API_KEY ishga tushirishda (docker-compose) beriladi — image ichida kalit saqlanmaydi.
COPY server.js ./
USER node
EXPOSE 3000
HEALTHCHECK --interval=10s --timeout=3s --retries=5 CMD wget -qO- http://127.0.0.1:3000/health >/dev/null || exit 1
CMD ["node", "server.js"]
