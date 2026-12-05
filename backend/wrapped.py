import json
import sys
from getpass import getpass

import pandas as pd

from categorize import categorize
from statements import parse_statement

# Your top spending category (ignoring transfers) decides your money personality
PERSONALITIES = {
    "Card & POS": "The Swipe Lord",
    "Online shopping": "Add-to-Cart Champion",
    "Airtime & data": "Always Online",
    "Bills": "Responsible Adult",
    "Cash withdrawal": "Cash is King",
}


def naira(amount):
    return round(float(amount), 2)


def first_name(name):
    """Only first names go on share cards: the other person didn't agree to be posted."""
    return name.split()[0].title() if name.strip() else "Someone"


def top_person(rows, column):
    """Who you sent the most money to (column="debit") or got the most from (column="credit")."""
    transfers = rows[(rows.category == "Transfers") & (rows.party != "")]
    totals = transfers.groupby(transfers.party.str.upper())[column].agg(["sum", "size"])
    if totals.empty:
        return None
    name = totals["sum"].idxmax()
    return {"name": first_name(name), "amount": naira(totals.loc[name, "sum"]), "times": int(totals.loc[name, "size"])}


def wrapped(statements):
    """statements: a list of (owner, transactions) from parse_statement. Returns the Wrapped stats."""
    df = pd.concat([categorize(owner, rows) for owner, rows in statements], ignore_index=True)
    real = df[~df.internal]
    spent, received = real[real.debit > 0], real[real.credit > 0]

    by_category = spent.groupby("category").debit.sum().sort_values(ascending=False)
    by_day = spent.groupby(spent.date.dt.date).debit.sum()
    by_month = spent.groupby(spent.date.dt.strftime("%B %Y")).debit.sum()
    fun_spending = [c for c in by_category.index if c in PERSONALITIES]

    return {
        "name": first_name(statements[0][0]),
        "from": str(df.date.min().date()),
        "to": str(df.date.max().date()),
        "total_spent": naira(spent.debit.sum()),
        "total_received": naira(received.credit.sum()),
        "transactions": len(real),
        "spending_by_category": {category: naira(amount) for category, amount in by_category.items()},
        "top_person_sent": top_person(spent, "debit"),
        "top_person_received": top_person(received, "credit"),
        "biggest_day": {"date": str(by_day.idxmax()), "amount": naira(by_day.max())},
        "biggest_month": {"month": by_month.idxmax(), "amount": naira(by_month.max())},
        "bank_charges": naira(by_category.get("Bank charges", 0)),
        "interest_earned": naira(received[received.category == "Interest"].credit.sum()),
        "personality": PERSONALITIES[fun_spending[0]] if fun_spending else "The Plug",
    }


if __name__ == "__main__":
    # e.g. uv run wrapped.py samples/opay.pdf samples/alat.pdf
    statements = [parse_statement(path, getpass(f"Password for {path} (press Enter if none): ") or None)
                  for path in sys.argv[1:]]
    print(json.dumps(wrapped(statements), indent=2))