from pathlib import Path

import pytest
from fastapi.testclient import TestClient

import api

client = TestClient(api.app)
SAMPLE = Path("samples/alat.pdf")  # your own statement; never committed, so this test only runs on your machine


@pytest.fixture(autouse=True)
def reset_rate_limit():
    api.recent.clear()


def upload(name, data):
    return [("files", (name, data, "application/pdf"))]


def test_rejects_files_that_are_not_pdfs():
    response = client.post("/wrapped", files=upload("notes.pdf", b"hello"))
    assert response.status_code == 422
    assert "isn't a PDF" in response.json()["detail"]


def test_rejects_too_many_files():
    response = client.post("/wrapped", files=upload("a.pdf", b"%PDF-") * 6)
    assert response.status_code == 400


def test_rate_limit():
    codes = [client.post("/wrapped", files=upload("a.pdf", b"x")).status_code for _ in range(api.RATE_LIMIT + 1)]
    assert codes[-1] == 429 and 429 not in codes[:-1]


@pytest.mark.skipif(not SAMPLE.exists(), reason="needs a real statement in samples/")
def test_real_statement():
    response = client.post("/wrapped", files=upload("alat.pdf", SAMPLE.read_bytes()))
    assert response.status_code == 200
    assert response.json()["wrapped"]["total_spent"] > 0

@pytest.mark.skipif(not SAMPLE.exists(), reason="needs a real statement in samples/")
def test_peek_returns_alerts():
    response = client.post("/peek", files=[("file", ("alat.pdf", SAMPLE.read_bytes(), "application/pdf"))])
    alerts = response.json()["alerts"]
    assert response.status_code == 200 and alerts
    assert {alert["tag"] for alert in alerts} <= {"DR", "CR"} and all(alert["amount"] > 0 for alert in alerts)


def test_peek_ignores_non_pdfs():
    response = client.post("/peek", files=[("file", ("notes.pdf", b"hello", "application/pdf"))])
    assert response.json() == {"alerts": []}


@pytest.mark.parametrize("bank", ["opay", "alat", "access", "gtb", "kuda", "palmpay"])
def test_each_bank_makes_a_wrapped(bank):
    sample = Path(f"samples/{bank}.pdf")
    if not sample.exists():
        pytest.skip(f"no {bank} sample in samples/")
    response = client.post("/wrapped", files=upload(f"{bank}.pdf", sample.read_bytes()))
    assert response.status_code == 200
    assert response.json()["wrapped"]["transactions"] > 0


def test_rate_limit_counts_the_visitor_behind_a_proxy(monkeypatch):
    monkeypatch.setattr("api.RATE_LIMIT", 1)
    # Cloud Run adds the real address last; whatever comes before it, the visitor could have made up
    ask = lambda real, fake="1.2.3.4": client.post("/bank-request", data={"bank": "Zenith"},
                                                   headers={"x-forwarded-for": f"{fake}, {real}"}).status_code
    assert ask("203.0.113.1") == 200
    assert ask("203.0.113.1", fake="5.6.7.8") == 429  # same visitor: a made-up address doesn't get them past the limit
    assert ask("203.0.113.2") == 200  # someone else


def test_bank_request_only_takes_known_banks():
    assert client.post("/bank-request", data={"bank": "Ada's secret bank"}).status_code == 422


def test_alat_rows_printed_twice_are_read_once():
    from statements import undouble
    assert undouble("0055--JJaann-- TTOO BBAANNKK") == "05-Jan- TO BANK"  # made-up text
