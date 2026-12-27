FROM node:22-alpine

# Pick up the latest security fixes for the OS packages
RUN apk upgrade --no-cache

WORKDIR /app

# Install dependencies first so Docker can cache this layer.
# npm is removed afterwards: the running app only needs node, and less software means fewer vulnerabilities.
COPY package*.json ./
RUN chmod 644 package*.json \
 && npm ci --omit=dev \
 && npm cache clean --force \
 && rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack \
           /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack /root/.npm

COPY server.js ./
# Make sure the non-root user can read the code, whatever permissions the files had on the host
RUN chmod -R a+rX /app

# Don't run as root
USER node

EXPOSE 5000

HEALTHCHECK --interval=15s --timeout=3s --start-period=20s --retries=3 \
  CMD wget -qO- http://127.0.0.1:5000/api/live || exit 1

CMD ["node", "server.js"]
