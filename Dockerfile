# Trivium API. Small image: run-time libraries only (requirements-serve.txt), then the package without its heavy extras.
#   docker build -t trivium-api .
#   docker run -p 8080:8080 -v /host/data:/data -e ANTHROPIC_API_KEY=... -e TRIVIUM_CORS_ORIGINS=https://your-app trivium-api
# The public bundle is read from TRIVIUM_BUNDLE (default /data/public_bundle). Bake it in for hosts with no volume:
#   docker build --build-arg BUNDLE=path/to/public_bundle -t trivium-api .   (path inside the build context)
# The Ask spend ledger is a SQLite file next to the bundle (keep /data on storage that survives restarts), or Firestore
# with TRIVIUM_LEDGER=firestore on hosts whose disk is wiped on restart.
FROM python:3.11-slim
ENV PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1 PIP_DISABLE_PIP_VERSION_CHECK=1 PYTHONDONTWRITEBYTECODE=1
WORKDIR /app
COPY requirements-serve.txt ./
RUN pip install -r requirements-serve.txt
COPY pyproject.toml README.md ./
COPY src ./src
RUN pip install --no-deps .
ARG BUNDLE=
COPY ${BUNDLE:-pyproject.toml} /tmp/bundle-or-marker
RUN if [ -d /tmp/bundle-or-marker ]; then mkdir -p /data && cp -r /tmp/bundle-or-marker /data/public_bundle; fi; rm -rf /tmp/bundle-or-marker
RUN useradd --create-home app && mkdir -p /data && chown -R app /data
USER app
ENV TRIVIUM_BUNDLE=/data/public_bundle PORT=8080 TRIVIUM_TRUST_PROXY=1
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s CMD python -c "import os,urllib.request; urllib.request.urlopen('http://127.0.0.1:%s/health' % os.environ.get('PORT','8080'), timeout=4)"
CMD ["sh", "-c", "exec uvicorn --factory trivium.api.app:create_app --host 0.0.0.0 --port ${PORT}"]
