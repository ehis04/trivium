# Trivium API. No data is baked in: mount the public bundle and a volume for the Ask spend ledger at /data.
#   docker build -t trivium-api .
#   docker run -p 8000:8000 -v /host/data:/data -e ANTHROPIC_API_KEY=... -e TRIVIUM_CORS_ORIGINS=https://your-app trivium-api
# /data/public_bundle  the output of `trivium export`
# /data/ask_spend.sqlite  created on first start; keep /data on storage that survives redeploys, so the monthly cap holds
FROM python:3.11-slim
ENV PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1 PIP_DISABLE_PIP_VERSION_CHECK=1
WORKDIR /app
COPY pyproject.toml README.md ./
COPY src ./src
RUN pip install ".[api]"
RUN useradd --create-home app && mkdir -p /data && chown app /data
USER app
ENV TRIVIUM_BUNDLE=/data/public_bundle
EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/health', timeout=4)"
CMD ["uvicorn", "--factory", "trivium.api.app:create_app", "--host", "0.0.0.0", "--port", "8000"]
