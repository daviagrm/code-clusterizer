FROM node:24-slim AS frontend
WORKDIR /web
COPY clusterizer-frontend/package.json clusterizer-frontend/package-lock.json ./
RUN npm ci
COPY clusterizer-frontend/ ./
RUN npm run build

FROM python:3.13-slim
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    FRONTEND_DIR=/app/static
WORKDIR /app
COPY clusterizer-backend/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY clusterizer-backend/app ./app
COPY clusterizer-backend/migracoes ./migracoes
COPY --from=frontend /web/dist ./static
RUN useradd --system --no-create-home app
USER app
CMD exec uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000} --proxy-headers --forwarded-allow-ips="*"
