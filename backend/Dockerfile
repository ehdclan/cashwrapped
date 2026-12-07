# The FastAPI server, as Cloud Run runs it (see "Deploy for free" in the README)
FROM python:3.13-slim
COPY --from=ghcr.io/astral-sh/uv:0.12.5 /uv /usr/local/bin/uv

WORKDIR /app
COPY pyproject.toml uv.lock ./
# scikit-learn (and scipy) are only for training the categorizer, so they stay out: a much smaller image
RUN uv sync --frozen --no-dev --no-install-project --no-install-package scikit-learn --no-install-package scipy
# Only the app's code: statements, labels and notebooks never go into the image (also see .dockerignore)
COPY api.py isolate.py statements.py categorize.py wrapped.py ./

# Cloud Run says which port to use in $PORT (8080); 8000 when you run the image yourself
CMD exec .venv/bin/fastapi run api.py --port ${PORT:-8000}
