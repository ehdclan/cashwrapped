import re
import sys
from getpass import getpass

import pandas as pd
import pdfplumber

MONEY = r"[\d,]+\.\d{2}"

# Middle line of a transaction: "A12345678 <some description> 5,000.00 80,601.99"
MAIN = re.compile(rf"^(?P<reference>[A-Z]\d+) (?P<description>.*?) ?(?P<amount>{MONEY}) (?P<balance>{MONEY})$")
DAY_MONTH = re.compile(r"^(\d{2}-[A-Z][a-z]{2}-) ?")  # "05-Jan-" on the line above
YEAR = re.compile(r"^(\d{4}) ?")                      # "2026" on the line below
HEADER = re.compile(r"^(Reference|Number)$|Transaction Details")
TOTALS = re.compile(rf"Total Credit Total Debit\n.*?({MONEY}) ({MONEY})")
MAX_GAP = 25


def to_number(text):
    return float(text.replace(",", ""))


def parse_page(page):
    lines = [l for l in page.extract_text_lines() if not HEADER.search(l["text"])]
    main_lines = [l for l in lines if MAIN.match(l["text"])]
    if not main_lines:
        return []

    # Attach each leftover line to the closest main line
    extras = [[] for _ in main_lines]
    for line in lines:
        if MAIN.match(line["text"]):
            continue
        gaps = [abs(line["top"] - m["top"]) for m in main_lines]
        nearest = gaps.index(min(gaps))
        if gaps[nearest] <= MAX_GAP:
            extras[nearest].append(line)

    rows = []
    for main, extra in zip(main_lines, extras):
        row = MAIN.match(main["text"]).groupdict()
        day_month = year = ""
        above, below = [], []
        for line in extra:
            text = line["text"]
            if line["top"] < main["top"]:
                found = DAY_MONTH.match(text)
                if found:
                    day_month, text = found.group(1), text[found.end():]
                above.append(text)
            else:
                found = YEAR.match(text)
                if found:
                    year, text = found.group(1), text[found.end():]
                below.append(text)
        row["date"] = day_month + year
        row["description"] = " ".join(filter(None, above + [row["description"]] + below))
        rows.append(row)
    return rows


def split_debit_credit(df, total_debit):
    """Use the change in balance to decide if each amount was money in or out.

    ALAT lists oldest first, and its "Opening Balance" already includes the first
    transaction, so the first row is settled using the statement's Total Debit instead.
    """
    change = df.balance.diff()
    bad = ((change.abs() - df.amount).abs() >= 0.01)[1:].sum()
    if bad:
        print(f"Warning: {bad} rows where the balance doesn't add up", file=sys.stderr)

    first = df.amount.iloc[0]
    other_debits = df.amount[1:][change[1:] < 0].sum()
    change.iloc[0] = -first if abs(other_debits + first - total_debit) < 0.01 else first

    df["debit"] = df.amount.where(change < 0, 0.0)
    df["credit"] = df.amount.where(change > 0, 0.0)

path = sys.argv[1]
password = getpass("PDF password (press Enter if none): ") or None

rows = []
with pdfplumber.open(path, password=password) as pdf:
    total_debit = to_number(TOTALS.search(pdf.pages[0].extract_text()).group(2))
    for page in pdf.pages:
        rows.extend(parse_page(page))

df = pd.DataFrame(rows)
df["amount"] = df.amount.map(to_number)
df["balance"] = df.balance.map(to_number)
df["date"] = pd.to_datetime(df["date"], format="%d-%b-%Y")
split_debit_credit(df, total_debit)
df = df[["date", "reference", "description", "debit", "credit", "balance"]]

out = path.rsplit(".", 1)[0] + ".csv"  # saved next to the PDF, inside samples/, which git ignores
df.to_csv(out, index=False)

print(f"Saved {len(df)} rows to {out}")
print(f"Debits:  {(df.debit > 0).sum()} totalling ₦{df.debit.sum():,.2f}")
print(f"Credits: {(df.credit > 0).sum()} totalling ₦{df.credit.sum():,.2f}")