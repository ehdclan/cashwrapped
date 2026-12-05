import re
import sys
from getpass import getpass

import pdfplumber


SAFE_WORDS = {
    "date", "time", "value", "trans", "transaction", "description", "narration", "details",
    "remarks", "reference", "number", "debit", "credit", "amount", "balance", "after",
    "channel", "withdrawal", "withdrawals", "deposit", "deposits", "money", "in", "out",
    "opening", "closing", "total", "count",
}


def mask_word(word):
    if re.sub(r"[^A-Za-z]", "", word).lower() in SAFE_WORDS:
        return word
    word = re.sub(r"[A-Z]", "A", word)
    word = re.sub(r"[a-z]", "a", word)
    return re.sub(r"\d", "0", word)


def mask(text):
    """Mask every word except common column titles like 'Debit' or 'Balance'."""
    if text is None:
        return None
    return re.sub(r"\S+", lambda m: mask_word(m.group()), text)


path = sys.argv[1]
password = getpass("PDF password (press Enter if none): ") or None

with pdfplumber.open(path, password=password) as pdf:
    print(f"Pages: {len(pdf.pages)}")
    page = pdf.pages[0]

    print("\n--- RAW TEXT (masked) ---")
    print(mask(page.extract_text()))

    print("\n--- TABLES ---")
    for i, table in enumerate(page.extract_tables()):
        print(f"\nTable {i} ({len(table)} rows):")
        for row in table[:10]:
            print([mask(cell) for cell in row])