import json
import re
import sys
from getpass import getpass

import pandas as pd

from categorize import categorize
from statements import parse_statement

# Your top spending category (ignoring transfers) decides your money personality
PERSONALITIES = {
    "Betting": "The Odds Whisperer. OGBAFIA!",
    "Food": "The Foodie",
    "Card": "The Swipe Lord",
    "Online shopping": "Add-to-Cart Champion",
    "Transport": "Always on the Move",
    "TV & subscriptions": "The Binge Watcher",
    "Airtime & data": "Always Online",
    "Electricity": "Keeper of the Light",
    "Bills": "Responsible Adult",
    "Cash withdrawal": "Cash is King",
    "Church & giving": "The Cheerful Giver",
    "Gifts": "The Generous One",
    "Family": "Family First",
    "Loans": "The Village Bank",
    "Looking good": "The Drip Lord",
    "Rent & home": "Home Keeper",
}

# Big Nigerian brands that get their own slide when they show up in a statement
MERCHANTS = {
    # Delivery and online shops
    "Chowdeck": "CHOWDECK", "Glovo": "GLOVO", "Heyfood": "HEYFOOD", "Konga": "KONGA", "Jumia": "JUMIA",
    # Supermarkets
    "Bokku Mart": "BOKKU", "Spar Market": r"SPAR(?!KLE)", "Shoprite": "SHOPRITE", "Jendol": "JENDOL",
    "Ebeano": "EBEANO", "Justrite": "JUSTRITE", "Hubmart": "HUBMART", "Market Square": "MARKET ?SQUARE",
    # Fast food
    "Domino's": "DOMINO", "KFC": r"\bKFC\b", "Chicken Republic": "CHICKEN ?REP|PIE ?EXPRESS|FOOD ?CONCEPTS",  # Food Concepts owns both, and often shows instead
    "Kilimanjaro": "KILIMANJARO",
    "Sweet Sensation": "SWEET ?SENSATION", "Tantalizers": "TANTALI[SZ]ER", "Cold Stone": "COLD ?STONE",
    # Cinemas
    "Filmhouse": "FILMHOUSE", "Genesis Cinemas": "GENESIS (CINEMA|DELUXE)", "Silverbird": "SILVERBIRD",
    # Pharmacies
    "HealthPlus": "HEALTH ?PLUS", "MedPlus": "MEDPLUS",
    # Fuel
    "TotalEnergies": "TOTALENERGIES", "Mobil": r"MOBIL(?!E)", "NNPC": "NNPC", "Conoil": "CONOIL",
}

# Brands whose logos go on a category's slide when your payments in that category mention them.
# Patterns only run on that category's payments, so loose ones like "MTN" are safe ("AIRTIMEALATMTN").
CATEGORY_BRANDS = {
    "Airtime & data": {"MTN": "MTN", "Airtel": "AIRTEL", "Glo": r"GLO(?!BAL)"},
    "TV & subscriptions": {"DStv": "DSTV", "GOtv": "GOTV", "Netflix": "NETFLIX", "Spotify": "SPOTIFY"},
    "Transport": {"Uber": "UBER", "Bolt": r"\bBOLT\b", "inDrive": "INDRIVE"},
    "Betting": {"SportyBet": "SPORTY", "Bet9ja": "BET9JA", "BetKing": "BETKING"},
    "Electricity": {"Ikeja Electric": "IKEJA|IKEDC", "Eko Electricity": "EKEDC|EKO ELECTRIC"},
}


def naira(amount):
    return round(float(amount), 2)


def first_name(name):
    """Only first names go on share cards: the other person didn't agree to be posted."""
    return name.split()[0].title() if name.strip() else "Someone"


def combine(statements):
    """statements: a list of (owner, transactions) from parse_statement. Returns real (non-internal) transactions."""
    df = pd.concat([categorize(owner, rows) for owner, rows in statements], ignore_index=True)
    return df[~df.internal]


def top_person(rows, column):
    """Who you sent the most money to (column="debit") or got the most from (column="credit")."""
    transfers = rows[(rows.category == "Transfers") & (rows.party != "")]
    totals = transfers.groupby(transfers.party.str.upper())[column].agg(["sum", "size"])
    if totals.empty:
        return None
    name = totals["sum"].idxmax()
    return {"name": name.title(), "amount": naira(totals.loc[name, "sum"]), "times": int(totals.loc[name, "size"])}

# Words too common to be anyone's "favourite note"
BORING = {"for", "the", "and", "you", "from", "with", "payment", "purchase", "transfer", "trf", "money",
          "funds", "balance", "thank", "thanks", "pls", "please", "new", "half", "this", "that"}


def favourite_note(spent):
    """The word you typed most in your transfer notes, e.g. {"word": "shawarma", "times": 24}."""
    names = set(" ".join(spent.party).lower().split())  # leave people's names out
    words = spent.note.str.lower().str.findall(r"[a-z]{3,}").explode().dropna()
    words = words[~words.isin(BORING | names)]
    if words.empty:
        return None
    counts = words.value_counts()
    return {"word": counts.index[0], "times": int(counts.iloc[0])}

def merchants(spent):
    """e.g. {"Chowdeck": {"amount": 142041.0, "times": 20}}, only for brands you actually paid."""
    result = {}
    for name, pattern in MERCHANTS.items():
        rows = spent[spent.description.str.contains(pattern, case=False)]
        if len(rows):
            result[name] = {"amount": naira(rows.debit.sum()), "times": len(rows)}
    return result

def category_brands(spent):
    """e.g. {"Airtime & data": ["MTN", "Airtel"]}: the brands you paid in each category, most paid first."""
    result = {}
    for category, brands in CATEGORY_BRANDS.items():
        descriptions = spent[spent.category == category].description
        counts = {name: descriptions.str.contains(pattern, case=False).sum() for name, pattern in brands.items()}
        if seen := sorted((name for name in counts if counts[name]), key=counts.get, reverse=True):
            result[category] = seen
    return result


def alert_note(row):
    """What a bank alert would say the money was for: a brand, a person's first name, or the category."""
    for name, pattern in [*MERCHANTS.items(), *CATEGORY_BRANDS.get(row.category, {}).items()]:
        if re.search(pattern, row.description, re.IGNORECASE):
            return name
    if row.party:
        return ("To " if row.debit > 0 else "From ") + first_name(row.party)
    return row.category


def alerts(real, count=8):
    """A few real transactions as bank alerts for the loading screen, e.g. {"tag": "DR", "amount": 4500.0, "note": "Chowdeck"}."""
    rows = real.iloc[1:count + 1]  # skip row 1: with only part of a statement read, its DR/CR can be wrong
    return [{"tag": "DR" if row.debit > 0 else "CR", "amount": naira(row.debit or row.credit), "note": alert_note(row)}
            for row in rows.itertuples()]


def wrapped(real, owner):
    spent, received = real[real.debit > 0], real[real.credit > 0]
        # Overlap on purpose: a transfer noted "shawarma" counts under Transfers and Food
    by_category = (spent.groupby("category").debit.sum()
                   .add(spent[spent.note_category != ""].groupby("note_category").debit.sum(), fill_value=0)
                   .sort_values(ascending=False))
    by_day = spent.groupby(spent.date.dt.date).debit.sum()
    by_month = spent.groupby(spent.date.dt.strftime("%B %Y")).debit.sum()
    fun_spending = [c for c in by_category.index if c in PERSONALITIES]

    return {
        "name": first_name(owner),
        "from": str(real.date.min().date()),
        "to": str(real.date.max().date()),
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
        "favourite_note": favourite_note(spent),
        "merchants": merchants(spent),
        "brands": category_brands(spent),
        "banks": sorted({account.split()[0] for account in real.account}),  # e.g. ["alat", "opay"]
        "personality": PERSONALITIES[fun_spending[0]] if fun_spending else "The Plug",
    }


def people(real):
    """Your stats with everyone you've sent money to or received money from, biggest first.

    The app gets this whole list once and searches it in the browser, so statements never need re-uploading.
    """
    rows = real[real.party != ""]
    result = []
    for name, group in rows.groupby(rows.party.str.upper()):
        sent, got = group[group.debit > 0], group[group.credit > 0]
        result.append({
            "name": name.title(),
            "sent": naira(sent.debit.sum()),
            "times_sent": len(sent),
            "biggest_sent": naira(sent.debit.max() if len(sent) else 0),
            "received": naira(got.credit.sum()),
            "times_received": len(got),
            "biggest_received": naira(got.credit.max() if len(got) else 0),
            "first": str(group.date.min().date()),
            "last": str(group.date.max().date()),
            "busiest_month": group.date.dt.strftime("%B %Y").value_counts().idxmax(),
        })
    return sorted(result, key=lambda p: p["sent"] + p["received"], reverse=True)


if __name__ == "__main__":
    # uv run wrapped.py samples/opay.pdf samples/alat.pdf
    # uv run wrapped.py --person chinedu samples/opay.pdf samples/alat.pdf
    paths = sys.argv[1:]
    query = None
    if paths[0] == "--person":
        query, paths = paths[1].upper(), paths[2:]

    statements = [parse_statement(path, getpass(f"Password for {path} (press Enter if none): ") or None)
                  for path in paths]
    real = combine(statements)
    if query:
        result = [p for p in people(real) if query in p["name"].upper()]
    else:
        result = wrapped(real, statements[0][0])
    print(json.dumps(result, indent=2))