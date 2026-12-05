from io import BytesIO

from fastapi import FastAPI, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware

from statements import parse_statement
from wrapped import combine, people, wrapped

MAX_FILES = 5
MAX_SIZE = 25 * 1024 * 1024  # 25MB per PDF

app = FastAPI()
# Lets the frontend (on its own address while developing) call this API
app.add_middleware(CORSMiddleware, allow_origins=["http://localhost:3000"], allow_methods=["POST"])


@app.post("/wrapped")
async def get_wrapped(files: list[UploadFile], passwords: list[str] = Form([])):
    """Upload 1-5 statement PDFs (and their passwords, in the same order). Nothing is saved."""
    if len(files) > MAX_FILES:
        raise HTTPException(400, f"Upload at most {MAX_FILES} statements at a time.")

    statements = []
    for i, file in enumerate(files):
        data = await file.read()
        if len(data) > MAX_SIZE:
            raise HTTPException(413, f"{file.filename} is too big (max 10MB).")
        password = passwords[i] if i < len(passwords) and passwords[i] else None
        try:
            statements.append(parse_statement(BytesIO(data), password))  # read in memory, never written to disk by us
        except ValueError as error:  # our own friendly messages, e.g. "we can't read this bank's statements yet"
            raise HTTPException(422, f"{file.filename}: {error}")
        except Exception:  # wrong password, not a real PDF, a layout we didn't expect...
            raise HTTPException(422, f"{file.filename}: we couldn't open this. Is it the right PDF and password?")

    real = combine(statements)
    return {"wrapped": wrapped(real, statements[0][0]), "people": people(real)}