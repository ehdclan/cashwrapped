"""Makes frontend/app/demo.json: a made-up year for the "Try it with a sample year" button.

Every name and number here is invented. The year runs through the real categorizer and Wrapped code,
so the demo always matches what a real statement would show. Run it again after changing wrapped.py:

    uv run make_demo.py
"""
import json
import random
from datetime import date, datetime, timedelta
from pathlib import Path

import pandas as pd

from wrapped import combine, people, wrapped

OUT = Path(__file__).parent.parent / "frontend" / "app" / "demo.json"
YEAR = 2026
random.seed(7)  # the same demo every time
rows = []


def at(day, hour=None):
    return datetime.combine(day, datetime.min.time()) + timedelta(hours=random.randint(8, 21) if hour is None else hour,
                                                                  minutes=random.randint(0, 59))


def out(when, amount, description):
    rows.append({"date": when, "description": description, "debit": float(amount), "credit": 0.0, "account": "opay wallet"})


def into(when, amount, description):
    rows.append({"date": when, "description": description, "debit": 0.0, "credit": float(amount), "account": "opay wallet"})


def send(when, amount, name, note=""):
    out(when, amount, f"Transfer to {name} | Access Bank | 0123456789 | {note}")
    out(when, 10, "Electronic Money Transfer Levy")


days = [date(YEAR, 1, 1) + timedelta(n) for n in range(340)]  # 1 January to 6 December
friends = ["TOLU ADEYEMI", "CHIDI OKAFOR", "AMAKA NWOSU", "IFE BALOGUN", "MUSA BELLO", "KEMI OGUNDIPE", "EMEKA OBI"]

for month in range(1, 13):
    payday = date(YEAR, month, 25)
    if payday <= days[-1]:
        into(at(payday, 9), 450_000, "Transfer from BRIGHTLINE LIMITED | Zenith Bank | 1012345678 | salary")
        send(at(payday + timedelta(1)), 150_000, "FUNKE ADEYEMI", "rent")          # rent, every month
        send(at(payday + timedelta(1)), 30_000, "MAMA NKECHI OKAFOR", "upkeep")   # home, every month
    into(at(date(YEAR, month, 1), 6), round(random.uniform(40, 90), 2), "OWealth Interest Earned")

for day in days:
    if day.weekday() < 5 and random.random() < 0.8:
        out(at(day, 7), 2500, "Shuttlers | ride to work")
    if random.random() < 0.18:
        out(at(day, 20), random.choice([4500, 6200, 8900, 12_400]), "OPay Card Payment | CHOWDECK TECHNOLOGIES")
    if day.weekday() == 5 and random.random() < 0.6:
        out(at(day, 11), random.randint(15, 60) * 1000, "OPay Card Payment | BOKKU MART")
    if random.random() < 0.08:
        out(at(day, 13), random.choice([5800, 7200]), "OPay Card Payment | CHICKEN REPUBLIC")
    if random.random() < 0.06:
        out(at(day, 22), random.choice([3500, 5400, 7800]), "OPay Card Payment | BOLT.EU")
    if random.random() < 0.2:
        out(at(day), random.choice([500, 1000, 1500]), "Airtime | 08031234567 | MTN")
    if random.random() < 0.05:
        out(at(day, 23), random.choice([1000, 2000, 5000]), "Transfer to SPORTYBET | Paystack | 0000000000 | betting")
    if random.random() < 0.25:
        friend = random.choice(friends)
        send(at(day, random.choice([12, 19, 1])), random.choice([2000, 5000, 10_000, 15_000]), friend,
             random.choice(["shawarma", "food", "transport", "", "birthday", "suya", "drinks"]))
    if random.random() < 0.08:
        friend = random.choice(friends[:3])
        into(at(day), random.choice([5000, 10_000, 20_000]), f"Transfer from {friend} | GTBank | 0123456789 | refund")
    if random.random() < 0.3:
        out(at(day), 50, "Stamp Duty")

for day in range(1, 16):  # 15 days in a row of data in March
    out(at(date(YEAR, 3, day)), 1000, "Mobile Data | 08031234567 | MTN | 1.5GB")
for day in range(1, 7):  # Detty December starts early
    out(at(date(YEAR, 12, day), 23), random.choice([25_000, 40_000, 60_000]), "OPay Card Payment | THE PLACE RESTAURANT")
out(at(date(YEAR, 2, 14), 21), 85_000, "OPay Card Payment | FILMHOUSE CINEMAS")  # Valentine's
out(at(date(YEAR, 7, 9), 15), 320_000, "OPay Card Payment | KONGA ONLINE")    # the new phone

statement = pd.DataFrame(rows).sort_values("date", ignore_index=True)
real = combine([("Demo User", statement)])
OUT.write_text(json.dumps({"wrapped": wrapped(real, "Demo User"), "people": people(real)}, default=str))
print(f"Wrote {OUT.name}: {len(real)} transactions")
