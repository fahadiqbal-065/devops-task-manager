FROM node:20-alpine

WORKDIR /app

# Install dependencies first so Docker can cache this layer
COPY package*.json ./
RUN chmod 644 package*.json && npm ci --omit=dev

COPY server.js ./
# Make sure the non-root user can read the code, whatever permissions the files had on the host
RUN chmod -R a+rX /app

# Don't run as root
USER node

EXPOSE 5000

HEALTHCHECK --interval=15s --timeout=3s --start-period=20s --retries=3 \
  CMD wget -qO- http://127.0.0.1:5000/api/live || exit 1

CMD ["node", "server.js"]
