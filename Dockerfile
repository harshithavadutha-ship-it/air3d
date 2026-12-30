FROM nginx:1.27-alpine

# Cloud Run / Antigravity Apps injects PORT (default 8080)
ENV PORT=8080

COPY nginx.conf.template /etc/nginx/templates/default.conf.template
COPY index.html styles.css /usr/share/nginx/html/
COPY src/ /usr/share/nginx/html/src/

EXPOSE 8080
CMD ["nginx", "-g", "daemon off;"]
