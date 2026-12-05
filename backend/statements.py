import re
import sys
from bisect import bisect
from getpass import getpass

import pandas as pd
import pdfplumber

MONEY = r"[\d,]+\.\d{2}"
OPAY_ROW = re.compile(
    rf"^(?P<date>\d{{2}} \w{{3}} \d{{4}} [\d:]{{8}}) \d{{2}} \w{{3}} \d{{4}} (?P<desc>.*?) ?"
    rf"(?P<debit>{MONEY}|--) (?P<credit>{MONEY}|--) (?:{MONEY}|--) .+ \S+$"
)
ALAT_ROW = re.compile(rf"^[A-Z]\d+ (?P<desc>.*?) ?(?P<amount>{MONEY}) (?P<balance>{MONEY})$")
# Column headers and summary lines, so they don't get glued onto descriptions
JUNK = re.compile(r"Trans\. Time|Account Period:|Opening Balance|Closing Balance|^₦|Transaction Details|^(Reference|Number)$")
MAX_PAGES = 300
MAX_GAP = 25  # wrapped description lines sit within ~25pt of their transaction's main line


def find(pattern, text):
    """re.search that fails with a friendly message instead of a confusing crash."""
    found = re.search(pattern, text)
    if not found:
        raise ValueError("Sorry, we couldn't read this statement.")
    return found


def read_lines(path, password, pages=None):
    """Every text line in the PDF (or in its first `pages` pages) as (y, text). y keeps counting down across pages."""
    with pdfplumber.open(path, password=password) as pdf:
        if len(pdf.pages) > MAX_PAGES: # huge PDFs take minutes to read and would tie up the server
            raise ValueError(f"Sorry, we can't read statements longer than {MAX_PAGES} pages.")
        return [(n * 10_000 + line["top"], line["text"])
                for n, page in enumerate(pdf.pages[:pages]) for line in page.extract_text_lines()]


def group(lines, row_pattern):
    """Find each transaction's main line and attach the wrapped lines just above and below it.

    Returns a list of (y, match, text_above, text_below).
    """
    matches = {i: m for i, (_, text) in enumerate(lines) if (m := row_pattern.match(text))}
    mains = list(matches)
    above, below = {i: [] for i in mains}, {i: [] for i in mains}
    for i, (y, text) in enumerate(lines):
        if i in above or JUNK.search(text):
            continue
        k = bisect(mains, i)  # the main lines just before and after this line
        nearest = min(mains[max(k - 1, 0):k + 1], key=lambda m: abs(lines[m][0] - y))
        if abs(lines[nearest][0] - y) <= MAX_GAP:
            (above if y < lines[nearest][0] else below)[nearest].append(text)
    return [(lines[i][0], matches[i], " ".join(above[i]), " ".join(below[i])) for i in mains]


def money(column):
    return pd.to_numeric(column.str.replace(",", "").replace("--", "0"))


def parse_opay(lines, text):
    savings_start = next((y for y, t in lines if t.startswith("Savings Account Period")), float("inf"))
    df = pd.DataFrame([{
        "date": row["date"],
        "description": " ".join(filter(None, [up, row["desc"], down])),
        "debit": row["debit"],
        "credit": row["credit"],
        "account": "opay savings" if y > savings_start else "opay wallet",
    } for y, row, up, down in group(lines, OPAY_ROW)])
    df["date"] = pd.to_datetime(df.date, format="%d %b %Y %H:%M:%S")
    df["debit"], df["credit"] = money(df.debit), money(df.credit)
    owner = find(r"Account Name Account Number\n(.+?) \d{10}", text)[1]
    return owner, df


def parse_alat(lines, text):
    rows = []
    for _, row, up, down in group(lines, ALAT_ROW):
        day_month = find(r"^(\d{2}-\w{3}-) ?(.*)", up)  # "05-Jan-" sits on the line above
        year = find(r"^(\d{4}) ?(.*)", down)            # "2026" sits on the line below
        rows.append({
            "date": day_month[1] + year[1],
            "description": " ".join(filter(None, [day_month[2], row["desc"], year[2]])),
            "amount": row["amount"],
            "balance": row["balance"],
        })
    df = pd.DataFrame(rows)
    df["date"] = pd.to_datetime(df.date, format="%d-%b-%Y")
    df["amount"], df["balance"] = money(df.amount), money(df.balance)

    # ALAT has one amount column: the balance going down means money out.
    # Its "Opening Balance" already includes row 1, so row 1 is settled with the statement's Total Debit.
    change = df.balance.diff()
    total_debit = float(find(rf"Total Credit Total Debit\n.*?{MONEY} ({MONEY})", text)[1].replace(",", ""))
    first_is_debit = abs(df.amount[1:][change[1:] < 0].sum() + df.amount[0] - total_debit) < 0.01
    change[0] = -1 if first_is_debit else 1
    df["debit"] = df.amount.where(change < 0, 0.0)
    df["credit"] = df.amount.where(change > 0, 0.0)

    kind = "savings" if "Savings" in find(r"Account Type.*\n(.+)", text)[1] else "current"
    df["account"] = f"alat {kind}"
    owner = find(r"Account Name\n(.+)", text)[1]
    return owner, df


def parse_statement(path, password=None, pages=None):
    """Returns (owner's name, transactions with columns date, description, debit, credit, account).

    pages: read only the first few pages, for a quick preview.
    """
    lines = read_lines(path, password, pages)
    text = "\n".join(t for _, t in lines)
    if "Trans. Time" in text:
        owner, df = parse_opay(lines, text)
    elif "Transaction Details" in text:
        owner, df = parse_alat(lines, text)
    else:
        raise ValueError("Sorry, we can't read this bank's statements yet.")
    return owner.title(), df[["date", "description", "debit", "credit", "account"]]


if __name__ == "__main__":
    # Check: these totals should match the summary at the top of the statement
    owner, df = parse_statement(sys.argv[1], getpass("PDF password (press Enter if none): ") or None)
    for account, rows in df.groupby("account"):
        print(f"{account}: {(rows.debit > 0).sum()} debits = ₦{rows.debit.sum():,.2f}, "
              f"{(rows.credit > 0).sum()} credits = ₦{rows.credit.sum():,.2f}")
