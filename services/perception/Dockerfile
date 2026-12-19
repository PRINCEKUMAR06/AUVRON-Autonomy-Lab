FROM python:3.11-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    AUVRON_INTRA_OP_THREADS=1

WORKDIR /app
COPY services/perception/requirements.txt /app/requirements.txt
RUN pip install --no-cache-dir -r /app/requirements.txt
COPY . /app
EXPOSE 8000
CMD ["sh", "-c", "uvicorn services.perception.app:app --host 0.0.0.0 --port \${PORT:-8000}"]
