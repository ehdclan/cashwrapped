from datetime import date

import pandas as pd

from wrapped import insights, longest_run


def row(day, debit=0.0, credit=0.0, category="Transfers", party="", description="Transfer"):
    return {"date": pd.Timestamp(day), "description": description, "debit": debit, "credit": credit,
            "account": "opay wallet", "category": category, "party": party, "note": "", "note_category": ""}


def fake_year():
    """Made-up people: a 300k salary each month, 90% gone ~8 days later (Feb is short); rent to Ada every month; 5 days of airtime."""
    rows = []
    for month in range(1, 7):
        rows.append(row(f"2026-{month:02}-25", credit=300_000, category="Salary", party="ACME LTD"))
        rows.append(row(f"2026-{month:02}-26", debit=100_000, party="ADA OBI"))
        for day in range(27, 31):  # spends the rest within days 26–34 after payday
            rows.append(row(f"2026-{month:02}-{day:02}" if day <= 28 else f"2026-{month % 12 + 1:02}-{day - 28:02}",
                            debit=50_000, category="Food", description="CHOWDECK"))
    for day in range(10, 15):
        rows.append(row(f"2026-03-{day}", debit=1000, category="Airtime & data", description="Airtime"))
    return pd.DataFrame(rows)


def test_longest_run():
    days = [date(2026, 1, d) for d in (1, 2, 5, 6, 7, 9)]
    assert longest_run(days) == (3, date(2026, 1, 5))


def test_insights_find_payday_streak_and_rent():
    found = {f["kind"]: f for f in insights(fake_year())}
    assert found["payday"]["days"] == 8 and found["payday"]["amount"] == 300_000
    assert found["airtime_streak"]["days"] == 5
    assert found["every_month"]["name"] == "Ada"
    assert all(0 <= f["score"] <= 1 for f in found.values())
