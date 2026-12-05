import re
import sys
from getpass import getpass

import pdfplumber


def mask(text):
    """Hide the content but keep the shape: 'GTB 12-Jan-2024 5,000.00' -> 'AAA 00-Aaa-0000 0,000.00'."""
    if text is None:
        return None
    text = re.sub(r"[A-Z]", "A", text)
    text = re.sub(r"[a-z]", "a", text)
    return re.sub(r"\d", "0", text)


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
        print("Header row (NOT masked, check it before sharing):", table[0])
        for row in table[1:10]:
            print([mask(cell) for cell in row])