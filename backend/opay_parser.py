import re
import sys
from getpass import getpass

import pandas as pd
import pdfplumber

MONEY = r"[\d,]+\.\d{2}"

# A transaction's main line starts with "12 Jan 2024 14:03:22 "
ROW_START = re.compile(r"^\d{2} [A-Z][a-z]{2} \d{4} \d{2}:\d{2}:\d{2} ")

# The full main line: time, value date, part of the description, debit, credit, balance, channel, reference
ROW = re.compile(
    rf"^(?P<time>\d{{2}} \w{{3}} \d{{4}} \d{{2}}:\d{{2}}:\d{{2}}) "
    rf"(?P<value_date>\d{{2}} \w{{3}} \d{{4}}) "
    rf"(?P<description>.*?) ?"
    rf"(?P<debit>{MONEY}|--) (?P<credit>{MONEY}|--) (?P<balance>{MONEY}|--) "
    rf"(?P<channel>.+?) (?P<reference>\S+)$"
)

MAX_GAP = 20  # wrapped description lines sit within ~20pt of their main line
SECTION = re.compile(r"^(\w+) Account Period:")
NOT_A_ROW = re.compile(r"Trans\. Time|Account Period:|Opening Balance|Closing Balance|^₦")


def parse_page(page, account):
    all_lines = page.extract_text_lines()
    # Where on the page a new account section starts, e.g. "Savings Account Period: ..."
    sections = [(l["top"], SECTION.match(l["text"]).group(1).lower()) for l in all_lines if SECTION.match(l["text"])]
    lines = [l for l in all_lines if not NOT_A_ROW.search(l["text"])]
    main_lines = [l for l in lines if ROW_START.match(l["text"])]
    if not main_lines:
        return [], (sections[-1][1] if sections else account)

    # Attach each leftover line to the closest main line
    extras = [[] for _ in main_lines]
    for line in lines:
        if ROW_START.match(line["text"]):
            continue
        gaps = [abs(line["top"] - m["top"]) for m in main_lines]
        nearest = gaps.index(min(gaps))
        if gaps[nearest] <= MAX_GAP:
            extras[nearest].append(line)

    rows = []
    for main, extra in zip(main_lines, extras):
        match = ROW.match(main["text"])
        if not match:
            print(f"Could not parse a row on page {page.page_number}", file=sys.stderr)
            continue
        row = match.groupdict()
        above = [l["text"] for l in extra if l["top"] < main["top"]]
        below = [l["text"] for l in extra if l["top"] > main["top"]]
        row["description"] = " ".join(filter(None, above + [row["description"]] + below))
        row["account"] = account
        for top, name in sections:
            if top < main["top"]:
                row["account"] = name
        rows.append(row)
    return rows, (sections[-1][1] if sections else account)


def to_number(text):
    return 0.0 if text == "--" else float(text.replace(",", ""))


path = sys.argv[1]
password = getpass("PDF password (press Enter if none): ") or None

rows = []
account = "wallet"
with pdfplumber.open(path, password=password) as pdf:
    for page in pdf.pages:
        page_rows, account = parse_page(page, account)
        rows.extend(page_rows)

df = pd.DataFrame(rows)
for col in ["debit", "credit"]:
    df[col] = df[col].map(to_number)
df["balance"] = df.balance.map(lambda t: None if t == "--" else to_number(t))
df["time"] = pd.to_datetime(df["time"], format="%d %b %Y %H:%M:%S")
df["value_date"] = pd.to_datetime(df["value_date"], format="%d %b %Y")

out = path.rsplit(".", 1)[0] + ".csv"  # saved next to the PDF, inside samples/, which git ignores
df.to_csv(out, index=False)

print(f"Saved {len(df)} rows to {out}")
for name, acc in df.groupby("account"):
    print(f"{name}: {(acc.debit > 0).sum()} debits totalling ₦{acc.debit.sum():,.2f}, "
          f"{(acc.credit > 0).sum()} credits totalling ₦{acc.credit.sum():,.2f}")