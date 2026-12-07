import ipaddress
import logging
import os
import threading
import time
from collections import defaultdict, deque

from fastapi import FastAPI, Form, HTTPException, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.formparsers import MultiPartParser

import isolate
from statements import Unreadable
from wrapped import alerts, combine, people, wrapped

MAX_FILES = 5
MAX_SIZE = 6 * 1024 * 1024  # 6MB per PDF (a year of OPay is ~2MB). 5 x 6MB stays under Cloud Run's 32MiB per request
MAX_BODY = MAX_FILES * MAX_SIZE + 64 * 1024  # all the files, plus room for the form's other fields
RATE_LIMIT = 20              # requests (each Wrapped makes two: /peek and /wrapped)...
RATE_WINDOW = 60 * 60        # ...per IP address per hour

# Each statement is read in a child process (isolate.py) with these limits. Cloud Run gives the server 1 GiB in all.
WRAPPED_SECONDS = 240        # for all of one /wrapped request's files together; Cloud Run stops a request at 300
# Memory limits count address space, not memory in use. In the Docker image a child starts at ~650 MB of address
# space (libraries reserve it; ~70 MB is really used), and a year of OPay adds ~20 MB. So 900 MB leaves ~250 MB for
# the statement itself, and a child can't take more than that from the server's 1 GiB.
WRAPPED_MEMORY = 900 * 2**20
PEEK_SECONDS = 20
PEEK_MEMORY = 750 * 2**20    # 2 pages need far less
WRAPPED_SLOTS = threading.BoundedSemaphore(1)  # one full read at a time: two would need more memory than there is
PEEK_SLOTS = threading.BoundedSemaphore(1)     # its own slot, so a preview doesn't wait behind a full read

# Starlette keeps an upload in memory up to 1MB and writes the rest to a temporary file on disk. Statements must never
# touch the disk, so keep the whole upload in memory. The guard below caps the upload at MAX_BODY, so this is bounded.
MultiPartParser.spool_max_size = MAX_BODY

logging.basicConfig(format="%(message)s")  # printed lines show up in the host's logs
log = logging.getLogger("cashwrapped")
log.setLevel(logging.INFO)  # INFO for our own lines only: libraries stay at WARNING
logging.getLogger("pdfminer").setLevel(logging.ERROR)  # its warnings describe the PDF's insides

# No /docs, /redoc or /openapi.json: the public needn't see a map of the API. docs/development.md documents it.
app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)

recent = defaultdict(deque)  # visitor (IP address, or an IPv6 /64 network) -> times of its recent requests
# Limitation: kept in memory, so it resets when the server restarts, and each copy of the server counts
# separately. Move it to Redis if you ever run more than one copy.
MAX_VISITORS = 10_000  # past this many, forget visitors with no request in the last hour


def visitor_ip(request: Request):
    """Behind Cloud Run's proxy, every request seems to come from the proxy. Cloud Run adds the visitor's real address
    to the END of X-Forwarded-For; anything before it was sent by the visitor and could be made up."""
    forwarded = request.headers.get("x-forwarded-for", "").split(",")[-1].strip()
    return forwarded or (request.client.host if request.client else "unknown")


def visitor(ip):
    """Who the rate limit counts. One IPv6 home connection gets a whole /64 network (billions of addresses),
    so an IPv6 visitor counts as their /64, or they could switch address on every request."""
    try:
        address = ipaddress.ip_address(ip)
    except ValueError:
        return ip
    return str(ipaddress.ip_network(f"{address}/64", strict=False)) if address.version == 6 else ip


def too_many(who, now):
    if len(recent) > MAX_VISITORS:  # don't let the list of visitors grow forever
        for old in [v for v, hits in recent.items() if not hits or now - hits[-1] > RATE_WINDOW]:
            del recent[old]
    hits = recent[who]
    while hits and now - hits[0] > RATE_WINDOW:
        hits.popleft()
    if len(hits) >= RATE_LIMIT:
        return True
    hits.append(now)
    return False


@app.middleware("http")
async def guard(request: Request, call_next):
    """Turn away oversized uploads and over-eager clients before the upload is read,
    and keep crashes' details (which can quote a statement) out of the logs."""
    if request.method == "POST":
        # The size has to be known up front. Without Content-Length (a "chunked" upload), the size is only known after
        # the whole upload has arrived, however big. Browsers always send it for a form upload. The server
        # (uvicorn) stops reading a body at its Content-Length, so the number can't be a lie.
        try:
            size = int(request.headers["content-length"])
        except (KeyError, ValueError):
            return JSONResponse({"detail": "Please upload from the CashWrapped page."}, status_code=411)
        if size > MAX_BODY:
            return JSONResponse({"detail": "That upload is too big."}, status_code=413)
        if too_many(visitor(visitor_ip(request)), time.monotonic()):
            return JSONResponse({"detail": "Too many tries. Please wait a bit and try again."}, status_code=429)
    try:
        return await call_next(request)
    except Exception as error:  # noqa: BLE001 (on purpose: the error type only, never a traceback that quotes data)
        log.error("Crash in %s: %s", request.url.path, type(error).__name__)
        return JSONResponse({"detail": "Something went wrong on our side. Please try again."}, status_code=500)


# Added after the guard on purpose: the last middleware added runs first, so even the guard's
# "too many tries" replies get CORS headers and the browser can show their message.
# Only our own frontend may call this API from a browser. Set FRONTEND_URL when you deploy:
# one address, or several separated by commas ("https://cashwrapped.com,https://www.cashwrapped.com").
app.add_middleware(CORSMiddleware, allow_origins=os.environ.get("FRONTEND_URL", "http://localhost:3000").split(","),
                   allow_methods=["POST"])

# Banks people asked for when we couldn't read their statement. Only these names are ever recorded.
WANTED_BANKS = {"Moniepoint", "Zenith", "UBA", "First Bank", "Fidelity", "FCMB", "Sterling", "Stanbic IBTC", "Union Bank",
                "Wema", "Ecobank", "Paga", "FairMoney", "Carbon", "Other"}


@app.get("/ping")
def ping():
    """The homepage calls this when it opens, to wake a sleeping server early."""
    return {"ok": True}


@app.post("/bank-request")
def bank_request(bank: str = Form()):
    """Someone's bank isn't supported yet. Logs the bank's name, nothing else, so we know which reader to build next."""
    if bank not in WANTED_BANKS:
        raise HTTPException(422, "Unknown bank.")
    log.info("bank-request: %s", bank)
    return {"ok": True}


@app.post("/peek")
def peek(file: UploadFile, password: str = Form("")):
    """A few real transactions from the first 2 pages of one statement, so the loading screen can show
    them while /wrapped reads everything. Never fails: on any problem the loading screen keeps its samples.
    """
    data = file.file.read(MAX_SIZE + 1)
    if len(data) > MAX_SIZE or not data.startswith(b"%PDF-"):
        return {"alerts": []}
    try:
        statement = isolate.parse(data, password or None, pages=2,
                                  seconds=PEEK_SECONDS, memory=PEEK_MEMORY, slots=PEEK_SLOTS)
        return {"alerts": alerts(combine([statement]))}
    except Exception:  # noqa: BLE001 (on purpose: any failure just means no preview; /wrapped reports it)
        return {"alerts": []}


@app.post("/wrapped")
def get_wrapped(files: list[UploadFile], passwords: list[str] = Form([])):
    """Upload 1-5 statement PDFs (and their passwords, in the same order). Nothing is saved.

    A plain `def` (not `async def`), so it runs in a background thread while it waits for the statements to be read.
    """
    if len(files) > MAX_FILES:
        raise HTTPException(400, f"Upload at most {MAX_FILES} statements at a time.")

    deadline = time.monotonic() + WRAPPED_SECONDS
    statements = []
    for i, file in enumerate(files):
        data = file.file.read(MAX_SIZE + 1)  # never more than the limit, however big the file
        if len(data) > MAX_SIZE:
            raise HTTPException(413, f"{file.filename} is too big (max {MAX_SIZE // 1024 // 1024}MB).")
        if not data.startswith(b"%PDF-"):  # every real PDF starts with these bytes
            raise HTTPException(422, f"{file.filename} isn't a PDF.")
        password = passwords[i] if i < len(passwords) and passwords[i] else None
        try:
            # In a child process with memory and time limits; read in memory, never written to disk
            statements.append(isolate.parse(data, password, seconds=max(deadline - time.monotonic(), 1),
                                            memory=WRAPPED_MEMORY, slots=WRAPPED_SLOTS))
        except Unreadable as error:  # our own friendly messages, e.g. "we can't read this bank's statements yet"
            raise HTTPException(422, f"{file.filename}: {error}")
        except isolate.TooBig as error:
            log.warning("Statement over its limits: %s", error)  # "memory", "too slow", "busy" or "died"
            raise HTTPException(422, f"{file.filename}: this one is too big or too busy for us to read right now. "
                                     "Try again in a minute, or with a shorter date range.")
        except Exception as error:  # wrong password, a layout we didn't expect... (isolate gives the error type only)
            log.warning("Couldn't parse a statement: %s", error)
            raise HTTPException(422, f"{file.filename}: we couldn't open this. Is the password right?")

    real = combine(statements)
    return {"wrapped": wrapped(real, statements[0][0]), "people": people(real)}
