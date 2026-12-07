import re
import sys
from bisect import bisect
from collections import defaultdict
from getpass import getpass

import pandas as pd
import pdfplumber

MONEY = r"[\d,]+\.\d{2}"
OPAY_ROW = re.compile(
    rf"^(?P<date>\d{{2}} \w{{3}} \d{{4}} [\d:]{{8}}) \d{{2}} \w{{3}} \d{{4}} (?P<desc>.*?) ?"
    rf"(?P<debit>{MONEY}|--) (?P<credit>{MONEY}|--) (?:{MONEY}|--) .+ \S+$"
)
ALAT_ROW = re.compile(rf"^[A-Z]\d+ (?P<desc>.*?) ?(?P<amount>{MONEY}) (?P<balance>{MONEY})$")
# "11-MAR-26 11-MAR-26 NIP Transfer to ... 5,000.00 - 625.93": debit and credit columns, "-" when empty
ACCESS_ROW = re.compile(
    rf"^(?P<date>\d{{2}}-\w{{3}}-\d{{2}}) \d{{2}}-\w{{3}}-\d{{2}} ?(?P<desc>.*?) ?"
    rf"(?P<debit>-?{MONEY}|-) (?P<credit>{MONEY}|-) -?{MONEY}$"
)
# "04-Mar-2026 04-Mar-2026 'reference 6,000.00 6,193.58 branch remarks": one amount column; amounts can be ".13"
GTB_MONEY = r"[\d,]*\.\d{2}"
GTB_ROW = re.compile(
    rf"^(?P<date>\d{{2}}-\w{{3}}-\d{{4}}) \d{{2}}-\w{{3}}-\d{{4}} '.*? (?P<amount>{GTB_MONEY}) (?P<balance>{GTB_MONEY}) (?P<desc>.*)$"
)
# Column headers and summary lines, so they don't get glued onto descriptions
JUNK = re.compile(r"Trans\. Time|Account Period:|Opening Balance|Closing Balance|^₦|Transaction Details|^(Reference|Number)$"
                  r"|Posted Date|This is a computer|Customer Information Unit|^\.$")
MAX_PAGES = 300
# Real lines are under ~250 characters. Longer ones are skipped: the row patterns slow down with the square of a line's
# length, and one made-up 300,000-character line would keep the server busy for minutes
MAX_LINE = 1000
MAX_GAP = 25  # wrapped description lines sit within ~25pt of their transaction's main line
MAX_BELOW = 40  # GTB: up to 3 wrapped lines, all below the main line


class Unreadable(Exception):
    """A statement we can't read, with a message that's safe to show. Its own class, so the API never shows
    other errors' messages, which can quote the statement (pandas: 'Unable to parse string "ADA OBI"')."""


def find(pattern, text):
    """re.search that fails with a friendly message instead of a confusing crash."""
    found = re.search(pattern, text)
    if not found:
        raise Unreadable("Sorry, we couldn't read this statement.")
    return found


def read_lines(path, password, pages=None):
    """Every text line in the PDF (or in its first `pages` pages) as (y, text). y keeps counting down across pages."""
    with pdfplumber.open(path, password=password) as pdf:
        if len(pdf.pages) > MAX_PAGES: # huge PDFs take minutes to read and would tie up the server
            raise Unreadable(f"Sorry, we can't read statements longer than {MAX_PAGES} pages.")
        lines = []
        for n, page in enumerate(pdf.pages[:pages]):
            lines += [(n * 10_000 + line["top"], line["text"]) for line in page.extract_text_lines()
                      if len(line["text"]) <= MAX_LINE]
            page.close()  # pdfplumber keeps every page's layout until told otherwise: a year of OPay grew to 1 GB
        return lines


def group(lines, row_pattern, below_only=False):
    """Find each transaction's main line and attach the wrapped lines just above and below it
    (only below, for statements like GTB's where a description never starts above its row).

    Returns a list of (y, match, text_above, text_below).
    """
    matches = {i: m for i, (_, text) in enumerate(lines) if (m := row_pattern.match(text))}
    mains = list(matches)
    above, below = {i: [] for i in mains}, {i: [] for i in mains}
    for i, (y, text) in enumerate(lines):
        if i in above or JUNK.search(text):
            continue
        k = bisect(mains, i)  # the main lines just before and after this line
        candidates = mains[max(k - 1, 0):k] if below_only else mains[max(k - 1, 0):k + 1]
        if not candidates:
            continue
        nearest = min(candidates, key=lambda m: abs(lines[m][0] - y))
        if abs(lines[nearest][0] - y) <= (MAX_BELOW if below_only else MAX_GAP):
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


def undouble(text):
    """Some ALAT rows are printed twice, one copy on top of the other, so every letter comes out doubled:
    "0055--JJaann--". Keep one of each pair. (pdfplumber's dedupe_chars() does this too, but reads 7x slower.)"""
    return " ".join(w[::2] if len(w) % 2 == 0 and w[::2] == w[1::2] else w for w in text.split(" "))


def parse_alat(lines, text):
    rows = []
    for _, row, up, down in group(lines, ALAT_ROW):
        if not re.match(r"\d{2}-\w{3}-", up):
            up = undouble(up)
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


def by_balance(df, opening):
    """For statements with one amount column: money in when the balance went up, out when it went down."""
    up = df.balance.diff().fillna(df.balance.iloc[0] - opening) > 0
    df["credit"] = df.amount.where(up, 0.0)
    df["debit"] = df.amount.where(~up, 0.0)
    return df


def parse_access(lines, text):
    df = pd.DataFrame([{
        "date": row["date"],
        "description": " ".join(filter(None, [up, row["desc"], down])),
        "debit": row["debit"],
        "credit": row["credit"],
    } for _, row, up, down in group(lines, ACCESS_ROW)])
    df["date"] = pd.to_datetime(df.date, format="%d-%b-%y")
    debit, credit = money(df.debit.str.replace(r"^-$", "0", regex=True)), money(df.credit.str.replace(r"^-$", "0", regex=True))
    df["debit"], df["credit"] = debit.clip(lower=0), credit - debit.clip(upper=0)  # a reversal is a negative debit: money back in
    df = df[(df.debit > 0) | (df.credit > 0)]  # drops the "Opening Balance" row
    kind = "savings" if "SAVINGS" in find(r"Account Class: (.+)", text)[1].upper() else "current"
    df["account"] = f"access {kind}"
    return find(r"Account Name: (.+?)\s+Total", text)[1], df


def parse_gtb(lines, text):
    df = pd.DataFrame([{
        "date": row["date"],
        "description": " ".join(filter(None, [row["desc"], down])),
        "amount": row["amount"],
        "balance": row["balance"],
    } for _, row, _, down in group(lines, GTB_ROW, below_only=True)])
    df["date"] = pd.to_datetime(df.date, format="%d-%b-%Y")
    df["amount"], df["balance"] = money(df.amount), money(df.balance)
    df = by_balance(df, float(find(rf"Opening Balance ({GTB_MONEY})", text)[1].replace(",", "")))
    kind = "savings" if "SAVINGS" in find(r"Account Type (.+)", text)[1].upper() else "current"
    df["account"] = f"gtb {kind}"
    return find(r"CUSTOMER STATEMENT\n(.+)", text)[1], df


KUDA_COLUMNS = ["date", "money in", "money out", "category", "party", "note", "balance"]


def parse_kuda(path, password, pages, text):
    """Kuda prints Category, To/From and Description side by side, so plain text lines mix them up.
    Here every word goes into its column by where it sits on the page (the header's columns, from page 1).
    In vs out also comes from the column, not the balance: Kuda sometimes lists same-second rows out of order.
    """
    rows = []
    with pdfplumber.open(path, password=password) as pdf:
        edges = None
        for page in pdf.pages[:pages]:
            words = page.extract_words()
            page.close()  # free its layout (see read_lines)
            starts = [w for w in words if w["text"] == "Date/Time"]
            if starts:  # the column headers: the words on the "Date/Time" line
                edges = [w["x0"] for w in words if abs(w["top"] - starts[0]["top"]) < 2 and w["text"] != "In" and w["text"] != "Out"]
            if edges is None:
                continue
            mains = [w for w in words if re.fullmatch(r"\d{2}/\d{2}/\d{2}", w["text"]) and w["x0"] < edges[1]]
            for main, after in zip(mains, mains[1:] + [None]):
                bottom = min(after["top"] if after else float("inf"), main["top"] + 50)  # 50: past the footer
                cells, amounts = defaultdict(list), []
                for w in words:
                    if main["top"] - 2 <= w["top"] < bottom and w["text"].startswith("₦"):
                        amounts.append(w)
                    elif main["top"] - 2 <= w["top"] < bottom:
                        column = sum(edge <= w["x0"] + 5 for edge in edges) - 1  # the last column starting left of the word
                        cells[KUDA_COLUMNS[max(column, 0)]].append(w["text"])
                party = " ".join(cells["party"]).split("/")[0]
                amount = amounts[0]  # the first amount sits under Money In or Money Out; the last is the balance
                money_in = amount["x0"] < edges[2] - 5
                rows.append({
                    "date": main["text"],
                    "category": " ".join(cells["category"]),
                    "party": party.strip(" -"),
                    "note": " ".join(cells["note"]),
                    "debit": "0.00" if money_in else amount["text"][1:],
                    "credit": amount["text"][1:] if money_in else "0.00",
                })
    df = pd.DataFrame(rows)
    df["date"] = pd.to_datetime(df.date, format="%d/%m/%y")
    df["debit"], df["credit"] = money(df.debit), money(df.credit)
    # Shaped like ALAT's, so categorize.py finds the person ("to X") and the note ("- note")
    direction = df.debit.gt(0).map({True: "to", False: "from"})
    df["description"] = df.category + " " + direction + " " + df.party + " - " + df.note
    df["account"] = "kuda"
    return find(r"Account Number Date\n(.+)", text)[1], df


PALMPAY_DATE = re.compile(r"\d{2}/\d{2}/\d{4}")
PALMPAY_AMOUNT = re.compile(r"[+-]?[\d,]+\.\d{2}")  # "0.00" has no sign
PALMPAY_WRAP = 12  # a description wraps onto lines up to ~8pt above and below its row; rows are ~25pt apart


def parse_palmpay(path, password, pages):
    """PalmPay's description column is narrow, so a description wraps above and below its row ("Send to" / date line /
    the name). Lines can't tell which row a wrapped piece belongs to, so like Kuda, every word goes by where it sits:
    its column by x (the header's), its row by the nearest date line. Amounts carry a sign: + in, - out.
    """
    rows = []
    with pdfplumber.open(path, password=password) as pdf:
        first = pdf.pages[0].extract_words()
        header = next(w for w in first if w["text"] == "Detail")
        titles = sorted((w for w in first if abs(w["top"] - header["top"]) < 2), key=lambda w: w["x0"])
        detail_x = titles[[w["text"] for w in titles].index("Detail") - 1]["x0"]  # "Transaction Detail"
        id_x = titles[-2]["x0"]  # "Transaction ID"
        # The owner's name sits right of "Name", wrapping onto a second line when long
        name = next(w for w in first if w["text"] == "Name" and w["top"] < header["top"])
        owner = " ".join(w["text"] for w in first if abs(w["top"] - name["top"]) < 8 and w["x0"] > name["x1"] + 20)

        for page in pdf.pages[:pages]:
            words = page.extract_words()
            page.close()  # free its layout (see read_lines)
            mains = [w for w in words if PALMPAY_DATE.fullmatch(w["text"]) and w["x0"] < detail_x]
            if not mains:
                continue
            found = {id(m): {"date": [], "detail": [], "amount": None} for m in mains}
            for w in words:
                nearest = min(mains, key=lambda m: abs(m["top"] - w["top"]))
                if abs(nearest["top"] - w["top"]) > PALMPAY_WRAP:
                    continue
                row = found[id(nearest)]
                if w["x0"] < detail_x - 5 and abs(nearest["top"] - w["top"]) < 2:
                    row["date"].append(w["text"])
                elif w["x0"] < detail_x - 5 or w["x0"] >= id_x - 5:
                    continue  # the transaction ID column
                elif PALMPAY_AMOUNT.fullmatch(w["text"]) and abs(nearest["top"] - w["top"]) < 2:
                    row["amount"] = w["text"]
                else:
                    row["detail"].append(w["text"])  # words come top to bottom, left to right
            for m in mains:
                row = found[id(m)]
                amount = float(row["amount"].replace(",", ""))
                rows.append({"date": " ".join(row["date"]), "description": " ".join(row["detail"]),
                             "debit": max(-amount, 0.0), "credit": max(amount, 0.0)})
    df = pd.DataFrame(rows)
    df["date"] = pd.to_datetime(df.date, format="%m/%d/%Y %I:%M:%S %p")  # month first
    df = df[(df.debit > 0) | (df.credit > 0)]  # drops ₦0.00 rows
    # "Send to Some Bank Transfer - Ada Obi": the person is after the dash, so drop the bank
    df["description"] = df.description.str.replace(r"^Send to .*?\bTransfer ?- ?", "Send to ", regex=True)
    df["account"] = "palmpay"
    return owner, df


def parse_statement(path, password=None, pages=None):
    """Returns (owner's name, transactions with columns date, description, debit, credit, account).

    pages: read only the first few pages, for a quick preview.
    """
    lines = read_lines(path, password, pages)
    text = "\n".join(t for _, t in lines)
    # Which bank: only page 1's text, where each bank prints its headers. Later pages are mostly transfer notes, which
    # anyone who sends you money can write: a ₦10 transfer with the note "Trans. Time" mustn't make OPay's reader run
    first = "\n".join(t for y, t in lines if y < 10_000)
    if "Trans. Time" in first:
        owner, df = parse_opay(lines, text)
    elif "Transaction Detail Money In (NGN) Money Out (NGN)" in first:
        if hasattr(path, "seek"):
            path.seek(0)  # an upload in memory: read it again, this time word by word
        owner, df = parse_palmpay(path, password, pages)
    elif "Transaction Details" in first:
        owner, df = parse_alat(lines, text)
    elif "Posted Date Value Date" in first:
        owner, df = parse_access(lines, text)
    elif "Guaranty Trust Bank" in first:
        owner, df = parse_gtb(lines, text)
    elif "Kuda" in first and "Date/Time Money In" in first:
        if hasattr(path, "seek"):
            path.seek(0)  # an upload in memory: read it again, this time word by word
        owner, df = parse_kuda(path, password, pages, text)
    else:
        raise Unreadable("Sorry, we can't read this bank's statements yet.")
    return owner.title(), df[["date", "description", "debit", "credit", "account"]]


if __name__ == "__main__":
    # Check: these totals should match the summary at the top of the statement
    owner, df = parse_statement(sys.argv[1], getpass("PDF password (press Enter if none): ") or None)
    for account, rows in df.groupby("account"):
        print(f"{account}: {(rows.debit > 0).sum()} debits = ₦{rows.debit.sum():,.2f}, "
              f"{(rows.credit > 0).sum()} credits = ₦{rows.credit.sum():,.2f}")
