import re
import sys
from getpass import getpass

import pdfplumber

# Column titles stay readable; every other word is masked, e.g. "Ebuka 05-Jan-2026" -> "Aaaaa 00-Aaa-0000"
SAFE = {"date", "time", "value", "trans", "transaction", "description", "narration", "details", "remarks",
        "reference", "number", "debit", "credit", "amount", "balance", "after", "channel", "withdrawal",
        "withdrawals", "deposit", "deposits", "money", "in", "out", "opening", "closing", "total", "count"}


def mask(word):
    if re.sub(r"[^A-Za-z]", "", word).lower() in SAFE:
        return word
    return re.sub(r"\d", "0", re.sub(r"[a-z]", "a", re.sub(r"[A-Z]", "A", word)))


with pdfplumber.open(sys.argv[1], password=getpass("PDF password (press Enter if none): ") or None) as pdf:
    print(f"Pages: {len(pdf.pages)}")
    for line in pdf.pages[0].extract_text().splitlines():
        print(" ".join(map(mask, line.split())))
