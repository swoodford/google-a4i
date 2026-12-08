FROM nginx:alpine
# nginx:alpine renders /etc/nginx/templates/*.template with env vars at start; Cloud Run injects PORT.
ENV PORT=8080
COPY nginx/default.conf.template /etc/nginx/templates/default.conf.template
COPY index.html app.js charts.js config.js styles.css mock-brief.json /usr/share/nginx/html/
EXPOSE 8080
