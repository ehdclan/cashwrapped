import logging
import os
import time
from collections import defaultdict, deque
from io import BytesIO

from fastapi import FastAPI, Form, HTTPException, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from statements import parse_statement
from wrapped import alerts, combine, people, wrapped

MAX_FILES = 5
MAX_SIZE = 10 * 1024 * 1024  # 10MB per PDF
RATE_LIMIT = 20              # requests (each Wrapped makes two: /peek and /wrapped)...
RATE_WINDOW = 60 * 60        # ...per IP address per hour

log = logging.getLogger("cashwrapped")
app = FastAPI()

recent = defaultdict(deque)  # IP address -> times of its recent requests
# Limitation: kept in memory, so it resets when the server restarts, and each copy of the server counts
# separately. Move it to Redis if you ever run more than one copy.


@app.middleware("http")
async def guard(request: Request, call_next):
    """Turn away oversized uploads and over-eager clients before the upload is read."""
    if request.method == "POST":
        if int(request.headers.get("content-length", 0)) > MAX_FILES * MAX_SIZE:
            return JSONResponse({"detail": "That upload is too big."}, status_code=413)

        ip = request.client.host if request.client else "unknown"
        now, hits = time.monotonic(), recent[ip]
        while hits and now - hits[0] > RATE_WINDOW:
            hits.popleft()
        if len(hits) >= RATE_LIMIT:
            return JSONResponse({"detail": "Too many tries. Please wait a bit and try again."}, status_code=429)
        hits.append(now)
    return await call_next(request)


# Added after the guard on purpose: the last middleware added runs first, so even the guard's
# "too many tries" replies get CORS headers and the browser can show their message.
# Only our own frontend may call this API from a browser. Set FRONTEND_URL when you deploy.
app.add_middleware(CORSMiddleware, allow_origins=[os.environ.get("FRONTEND_URL", "http://localhost:3000")],
                   allow_methods=["POST"])


@app.post("/peek")
def peek(file: UploadFile, password: str = Form("")):
    """A few real transactions from the first 2 pages of one statement, so the loading screen can show
    them while /wrapped reads everything. Never fails: on any problem the loading screen keeps its samples.
    """
    data = file.file.read()
    if len(data) > MAX_SIZE or not data.startswith(b"%PDF-"):
        return {"alerts": []}
    try:
        return {"alerts": alerts(combine([parse_statement(BytesIO(data), password or None, pages=2)]))}
    except Exception:  # noqa: BLE001 (on purpose: any failure just means no preview; /wrapped reports it)
        return {"alerts": []}


@app.post("/wrapped")
def get_wrapped(files: list[UploadFile], passwords: list[str] = Form([])):
    """Upload 1-5 statement PDFs (and their passwords, in the same order). Nothing is saved.

    A plain `def` (not `async def`), so the slow PDF reading runs in a background thread
    and doesn't freeze the server for everyone else.
    """
    if len(files) > MAX_FILES:
        raise HTTPException(400, f"Upload at most {MAX_FILES} statements at a time.")

    statements = []
    for i, file in enumerate(files):
        data = file.file.read()
        if len(data) > MAX_SIZE:
            raise HTTPException(413, f"{file.filename} is too big (max 10MB).")
        if not data.startswith(b"%PDF-"):  # every real PDF starts with these bytes
            raise HTTPException(422, f"{file.filename} isn't a PDF.")
        password = passwords[i] if i < len(passwords) and passwords[i] else None
        try:
            statements.append(parse_statement(BytesIO(data), password))  # read in memory, never written to disk by us
        except ValueError as error:  # our own friendly messages, e.g. "we can't read this bank's statements yet"
            raise HTTPException(422, f"{file.filename}: {error}")
        except Exception as error:  # wrong password, a layout we didn't expect...
            log.warning("Couldn't parse a statement: %s", type(error).__name__)  # the error type only, never content
            raise HTTPException(422, f"{file.filename}: we couldn't open this. Is the password right?")

    real = combine(statements)
    return {"wrapped": wrapped(real, statements[0][0]), "people": people(real)}