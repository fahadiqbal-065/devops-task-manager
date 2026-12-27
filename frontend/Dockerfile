FROM nginx:stable-alpine

# Pick up the latest security fixes for the OS packages
RUN apk upgrade --no-cache

# Nginx config: serves the static site and proxies /api to the backend
COPY nginx.conf /etc/nginx/conf.d/default.conf

# Static website files
COPY index.html app.js style.css /usr/share/nginx/html/

# Nginx workers must be able to read the files, whatever permissions they had on the host
RUN chmod 644 /etc/nginx/conf.d/default.conf /usr/share/nginx/html/*

EXPOSE 80

HEALTHCHECK --interval=15s --timeout=3s --retries=3 \
  CMD wget -qO- http://127.0.0.1/ || exit 1
