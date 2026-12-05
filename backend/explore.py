import sys
from getpass import getpass

import pdfplumber

path = sys.argv[1]
password = getpass("PDF password (press Enter if none): ") or None

with pdfplumber.open(path, password=password) as pdf:
    print(f"Pages: {len(pdf.pages)}")
    page = pdf.pages[0]

    print("\n--- RAW TEXT ---")
    print(page.extract_text())

    print("\n--- TABLES ---")
    for i, table in enumerate(page.extract_tables()):
        print(f"\nTable {i} ({len(table)} rows):")
        for row in table[:10]:
            print(row)