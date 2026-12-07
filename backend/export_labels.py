"""Export every transaction in samples/ to data/labels.csv, for hand-labelling.

Run from backend/:  uv run python export_labels.py
People's names become PERSON and long numbers become NUM. Prints counts only.
"""
import re
from collections import Counter
from getpass import getpass
from pathlib import Path

import pandas as pd

from categorize import CATEGORIES, NOTE_CATEGORIES, categorize
from statements import parse_statement

OUT = Path("data/labels.csv")
# A party with one of these words is a business: keep its name, it tells the model what was bought
BUSINESS = r"\b(?:LTD|LIMITED|ENTERPRISES?|VENTURES?|STORES?|SHOP|KITCHEN|RESTAURANT|PHARMACY|SUPERMARKET|SERVICES|GLOBAL|NIG)\b"
# The "to X" name often catches the bank too. Banks say nothing about a person, so they stay.
BANKS = set("""opay alat wema kuda access gtb gtbank guaranty zenith uba fcmb fidelity sterling union polaris stanbic
ecobank keystone moniepoint palmpay paga providus jaiz vfd globus titan trust suntrust parallex unity heritage lotus
premium optimus signature first bank mfb microfinance plc nigeria digital payments""".split())
RULES = [*CATEGORIES.values(), *NOTE_CATEGORIES.values()]
# Anyone who sends you money writes the note, and a cell starting with one of these runs as a formula in Excel or
# Sheets ("=HYPERLINK(...)"). Such cells get a ' in front, which spreadsheets show as plain text.
FORMULA = r"^(?=[=+\-@\t\r])"


def unescape(column):
    """Undo the ' before a formula-like cell, after reading labels.csv (train_categorizer.py does the same)."""
    return column.str.replace(r"^'(?=[=+\-@\t\r])", "", regex=True)


def keep(word):
    """Bank names and words the category rules look for (a contact called "Gift") stay readable."""
    return len(word) < 3 or word.lower() in BANKS or any(re.fullmatch(rf"(?:{p})", word, re.I) for p in RULES)


# Pass 1: read every statement, so a contact found on one statement is masked on all of them
statements = []
for i, pdf in enumerate(sorted(Path("samples").glob("*.pdf")), 1):
    owner, df = parse_statement(pdf, getpass(f"Statement {i} password (Enter if none): ") or None)
    statements.append((owner, categorize(owner, df)))

names = set()
for owner, df in statements:
    people = df.party[df.category.isin(["Transfers", "Other"]) & ~df.party.str.contains(BUSINESS, case=False)]
    for name in [*people, owner]:
        names.add(name.strip())
        names.update(w for w in re.findall(r"[^\W\d_]+", name) if not keep(w))  # "Ada" alone, or "Obi Ada"
names.discard("")
# Longest first, so the full "Ada Obi" becomes one PERSON before "Ada" is tried
NAME = re.compile(rf"(?<!\w)(?:{'|'.join(map(re.escape, sorted(names, key=len, reverse=True)))})(?!\w)", re.I)

# Pass 2: mask and keep what the model needs
parts, internal = [], 0
for owner, df in statements:
    internal += df.internal.sum()
    df = df[~df.internal]  # moves between your own accounts: not a category
    text = (df.description.str.replace(NAME, "PERSON", regex=True)
            .str.replace(r"PERSON(?:\W+PERSON)+", "PERSON", regex=True)
            .str.replace(r"\d{6,}", "NUM", regex=True))  # account numbers and references
    parts.append(pd.DataFrame({
        "bank": df.account.str.split().str[0],
        "direction": df.debit.gt(0).map({True: "out", False: "in"}),
        "description": text,
        "regex": df.category,  # what the rules said: never edit this column
        "label": df.category,  # the right answer: fix this one
    }))

data = pd.concat(parts)
unique = data.drop_duplicates(["bank", "direction", "description"]).copy()

# A word seen in just one row may be a name the "to X" pattern missed (or a new merchant): look at those rows
words = unique.description.str.findall(r"[^\W\d_]{3,}")
seen = Counter(w.lower() for ws in words for w in set(ws))
unique["check"] = words.apply(lambda ws: any(seen[w.lower()] == 1 and not keep(w) and w != "PERSON" for w in ws))

# Keep labels already fixed by hand: adding a statement or changing the rules shouldn't undo them
KEY = ["bank", "direction", "description"]
unique["fresh"] = True  # True: a row the last export didn't have, so nobody has checked its label yet
if OUT.exists():
    before = pd.read_csv(OUT).assign(description=lambda d: unescape(d.description)).set_index(KEY).label
    kept = before.reindex(pd.MultiIndex.from_frame(unique[KEY])).to_numpy()
    unique["fresh"] = pd.isna(kept)
    unique["label"] = unique.label.where(unique.fresh, kept)
    print(f"Kept {(~unique.fresh).sum()} labels from the last export; {unique.fresh.sum()} rows are new")

OUT.parent.mkdir(exist_ok=True)
unique.assign(description=unique.description.str.replace(FORMULA, "'", regex=True)).to_csv(OUT, index=False)

print(f"{len(data)} transactions, {internal} internal moves left out, {len(unique)} unique rows written")
print(f"{len(names)} names and name parts masked, {unique.check.sum()} rows to check for leftover names\n")
print(unique.groupby(["bank", "regex"]).size().unstack(0, fill_value=0).to_string())
