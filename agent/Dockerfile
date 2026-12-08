FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY first_milestones ./first_milestones
COPY copilot ./copilot
ENV PORT=8080 GOOGLE_GENAI_USE_VERTEXAI=TRUE GOOGLE_CLOUD_LOCATION=us-central1
# ADK serves every agent package in the working dir. Set ALLOW_ORIGINS to the frontend URL.
CMD ["sh", "-c", "adk api_server --host 0.0.0.0 --port ${PORT} ${ALLOW_ORIGINS:+--allow_origins=$ALLOW_ORIGINS} ."]
