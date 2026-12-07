"""Tests for the upload limits and the privacy promises. They use tiny made-up PDFs, so they always run."""
import logging
import threading
import zlib
from io import BytesIO

import pandas as pd
import pytest
import starlette.formparsers
from fastapi.testclient import TestClient

import api
import isolate
from statements import MAX_LINE, Unreadable, read_lines

client = TestClient(api.app, raise_server_exceptions=False)


@pytest.fixture(autouse=True)
def reset_rate_limit():
    api.recent.clear()


def make_pdf(*lines, page2=()):
    """A PDF with these lines of text, top to bottom, and optionally a second page."""
    pages = [lines, page2] if page2 else [lines]
    objects = [b"<< /Type /Catalog /Pages 2 0 R >>",
               b"<< /Type /Pages /Kids [%s] /Count %d >>" % (b" ".join(b"%d 0 R" % (4 + 2 * i) for i in range(len(pages))),
                                                            len(pages)),
               b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"]
    for i, page in enumerate(pages):
        text = b" ".join(b"BT /F1 10 Tf 20 %d Td (%s) Tj ET" % (700 - 20 * n, line) for n, line in enumerate(page))
        stream = zlib.compress(text)
        objects += [b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents %d 0 R "
                    b"/Resources << /Font << /F1 3 0 R >> >> >>" % (5 + 2 * i),
                    b"<< /Length %d /Filter /FlateDecode >>\nstream\n%s\nendstream" % (len(stream), stream)]
    pdf, offsets = bytearray(b"%PDF-1.4\n"), []
    for n, body in enumerate(objects, 1):
        offsets.append(len(pdf))
        pdf += b"%d 0 obj\n%s\nendobj\n" % (n, body)
    xref = len(pdf)
    pdf += b"xref\n0 %d\n0000000000 65535 f \n" % (len(objects) + 1) + b"".join(b"%010d 00000 n \n" % o for o in offsets)
    pdf += b"trailer << /Size %d /Root 1 0 R >>\nstartxref\n%d\n%%%%EOF\n" % (len(objects) + 1, xref)
    return bytes(pdf)


def test_upload_without_a_size_is_refused():
    # A "chunked" upload has no Content-Length, so its size is only known once all of it has arrived
    response = client.post("/wrapped", content=iter([b"%PDF-"]), headers={"content-type": "multipart/form-data; boundary=b"})
    assert response.status_code == 411


def test_made_up_size_is_refused_not_a_crash():
    response = client.post("/bank-request", data={"bank": "UBA"}, headers={"content-length": "abc"})
    assert response.status_code == 411


def test_uploads_never_touch_the_disk(monkeypatch):
    """Starlette writes uploads over 1MB to a temporary file unless told not to."""
    made = []

    class Watched(starlette.formparsers.SpooledTemporaryFile):
        def __init__(self, *args, **kwargs):
            super().__init__(*args, **kwargs)
            made.append(self)

        def close(self):
            self.was_on_disk = self._rolled
            super().close()

    monkeypatch.setattr(starlette.formparsers, "SpooledTemporaryFile", Watched)
    big = b"%PDF-" + b"0" * (3 * 1024 * 1024)
    client.post("/wrapped", files=[("files", ("big.pdf", big, "application/pdf"))])
    assert made and not any(f.was_on_disk for f in made)


def test_crash_logs_never_quote_the_statement(monkeypatch, caplog):
    statement = ("Ada Obi", pd.DataFrame(columns=["date", "description", "debit", "credit", "account"]))
    monkeypatch.setattr(isolate, "parse", lambda *args, **kwargs: statement)

    def crash(_):
        raise ValueError('Unable to parse string "ADA OBI SECRET NOTE"')  # like pandas, quoting a transaction

    monkeypatch.setattr(api, "combine", crash)
    with caplog.at_level(logging.DEBUG):
        response = client.post("/wrapped", files=[("files", ("a.pdf", make_pdf(b"hi"), "application/pdf"))])
    assert response.status_code == 500
    assert "SECRET" not in caplog.text and "SECRET" not in response.text
    assert "ValueError" in caplog.text  # the type is still logged, so the crash can be found


def test_very_long_lines_are_skipped():
    """Long lines make the row patterns slow down with the square of their length, so they're never matched."""
    pdf = make_pdf(b"Transaction Details", b"A1 " + b"1," * MAX_LINE)
    assert [text for _, text in read_lines(BytesIO(pdf), None)] == ["Transaction Details"]


def test_a_child_that_takes_too_long_is_stopped():
    with pytest.raises(isolate.TooBig):
        isolate.parse(make_pdf(b"Transaction Details"), seconds=0.001, memory=2**40, slots=threading.BoundedSemaphore(1))


def test_friendly_messages_come_back_from_the_child():
    with pytest.raises(Unreadable, match="can't read this bank"):
        isolate.parse(make_pdf(b"Some Other Bank"), seconds=30, memory=2**40, slots=threading.BoundedSemaphore(1))


def test_bank_is_picked_from_its_headers_not_from_transfer_notes():
    # Page 1 has no bank's headers. On page 2, someone who sent money wrote "Trans. Time" (OPay's header) in the note
    pdf = make_pdf(b"Some Other Bank", page2=[b"Transfer from Ada - Trans. Time"])
    with pytest.raises(Unreadable, match="can't read this bank"):
        isolate.parse(pdf, seconds=30, memory=2**40, slots=threading.BoundedSemaphore(1))
