import json
import re
import sys
from getpass import getpass

import pandas as pd
from dateutil.easter import easter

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
    "Temu": r"\bTEMU\b", "AliExpress": "ALI ?EXPRESS",
    # Supermarkets
    "Bokku Mart": "BOKKU|ATREOS",  # Atreos runs Bokku, and its name often shows instead
    "Spar Market": r"SPAR(?!KLE)", "Shoprite": "SHOPRITE", "Jendol": "JENDOL",
    "Ebeano": "EBEANO", "Justrite": "JUSTRITE", "Hubmart": "HUBMART", "Market Square": "MARKET ?SQUARE",
    # Fast food
    "Domino's": "DOMINO", "KFC": r"\bKFC\b", "Chicken Republic": "CHICKEN ?REP|PIE ?EXPRESS|FOOD ?CONCEPTS",  # Food Concepts owns both, and often shows instead
    "Kilimanjaro": "KILIMANJARO", "Mega Chicken": "MEGA ?CHICKEN", "Tastee": "TASTEE", "Mr Biggs": r"MR\.? ?BIGG",
    "Burger King": "BURGER ?KING", "Cafe Neo": "CAFE ?NEO",
    # Restaurants
    "The Place": r"\bTHE ?PLACE\b", "Yakoyo": "YAKOYO", "Bukka Hut": "BUKKA ?HUT", "Ofada Boy": "OFADA ?BOY",
    "Amala Shitta": "SHITTA",
    "Sweet Sensation": "SWEET ?SENSATION", "Tantalizers": "TANTALI[SZ]ER", "Cold Stone": "COLD ?STONE",
    # Cinemas
    "Filmhouse": "FILMHOUSE", "Genesis Cinemas": "GENESIS (?:CINEMA|DELUXE)", "Silverbird": "SILVERBIRD",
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
    "Transport": {"Uber": "UBER", "Bolt": r"\bBOLT\b", "inDrive": "INDRIVE", "Shuttlers": "SHUTTLERS"},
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


# ---- Insights: small checks that each find one personal fact, or nothing (None).
# Each returns {"kind": ..., "score": 0–1 (how surprising), ...the fact}. The app shows the highest
# scores, so people see different slides. To add one: write a check, add it to insights(), add its
# slide in frontend/app/insights.ts.

AUTOMATIC = ["Bank charges", "Interest"]  # the bank does these, not you


def longest_run(days):
    """(length, first day) of the longest run of consecutive days. days: sorted, no repeats."""
    best, run = (0, None), 0
    for i, day in enumerate(days):
        run = run + 1 if i and (day - days[i - 1]).days == 1 else 1
        if run > best[0]:
            best = (run, days[i - run + 1])
    return best


def payday(spent, received):
    """How many days your pay lasts: from payday until you've spent 90% of it.

    Pay = the same source paying 30k+ in at least 3 months, at roughly the same amount each time.
    ponytail: no balance column on most statements, so "lasts" means spending, not the balance.
    """
    big = received[received.credit >= 30_000]
    big = big.assign(source=big.party.str.upper().where(big.category != "Salary", "SALARY"),
                     month=big.date.dt.to_period("M"))
    best = None
    for _, rows in big[big.source != ""].groupby("source"):
        per_month = rows.groupby("month").credit.sum()
        steady = per_month.std() < per_month.median() * 0.5 if len(per_month) > 1 else False
        if len(per_month) >= 3 and steady and (best is None or per_month.median() > best[1].median()):
            best = (rows.groupby("month").date.min(), per_month)
    if best is None:
        return None
    paydays, pay = best
    starts = list(paydays) + [spent.date.max() + pd.Timedelta(days=1)]
    lasted = []
    for start, end, amount in zip(starts, starts[1:], pay):
        window = spent[(spent.date >= start) & (spent.date < end)]
        gone = window.date[window.debit.cumsum() >= 0.9 * amount]
        if len(gone):
            lasted.append((gone.iloc[0] - start).days + 1)
        elif end != starts[-1]:  # lasted until the next payday (the last month may not be over yet)
            lasted.append((end - start).days)
    if not lasted:
        return None
    days = round(sum(lasted) / len(lasted))
    return {"kind": "payday", "score": max(0.4, 1 - days / 30), "days": days,
            "amount": naira(pay.median()), "months": len(pay)}


def clock(spent):
    """Night owl (midnight–4am), early bird (5–8am), or else your busiest hour. Only statements with times (OPay) can tell."""
    mine = spent[~spent.category.isin(AUTOMATIC)]
    timed = mine[(mine.date.dt.hour > 0) | (mine.date.dt.minute > 0)]
    if len(timed) < 30:
        return None
    hour = timed.date.dt.hour
    kind, rows = max([("night_owl", timed[hour < 4]), ("early_bird", timed[(hour >= 5) & (hour < 8)])],
                     key=lambda pair: len(pair[1]))
    share = len(rows) / len(timed)
    if share < 0.05:  # neither: the hour your money moves most, instead
        kind, rows, share = "peak_hour", timed[hour == hour.mode()[0]], 0.07
    return {"kind": kind, "score": min(share * 5, 1), "amount": naira(rows.debit.sum()), "times": len(rows),
            "hour": int(rows.date.dt.hour.mode()[0])}


def no_spend_streak(spent):
    """The longest stretch of days you spent nothing (bank charges don't count: the bank did those)."""
    days = pd.Series(sorted(set(spent[~spent.category.isin(AUTOMATIC)].date.dt.normalize())))
    if len(days) < 2:
        return None
    gaps = days.diff().dt.days - 1
    i = int(gaps.idxmax())
    if not 3 <= gaps[i] <= 45:  # longer than ~6 weeks: a quiet account, not a choice
        return None
    return {"kind": "no_spend_streak", "score": min(gaps[i] / 14, 1), "days": int(gaps[i]),
            "from": str((days[i - 1] + pd.Timedelta(days=1)).date()), "to": str((days[i] - pd.Timedelta(days=1)).date())}


def airtime_streak(spent):
    """The most days in a row you bought airtime or data."""
    days, start = longest_run(sorted(set(spent[spent.category == "Airtime & data"].date.dt.date)))
    if days < 3:
        return None
    return {"kind": "airtime_streak", "score": min(days / 10, 1), "days": days, "from": str(start)}


def favourite_day(spent):
    """The day of the week your money moves most."""
    mine = spent[~spent.category.isin(AUTOMATIC)]
    if len(mine) < 30:  # too few payments to have a pattern
        return None
    by_day = mine.groupby(mine.date.dt.day_name()).debit.sum()
    share = by_day.max() / by_day.sum()
    if share < 0.2:  # an even week (1/7 = 14% a day) isn't a story
        return None
    return {"kind": "favourite_day", "score": min((share - 1 / 7) * 4, 1), "day": by_day.idxmax(),
            "amount": naira(by_day.max()), "share": round(share * 100)}


# ponytail: Sallah follows the moon, so its dates are typed in. Add each new year's from the official announcement.
SALLAH = ["2025-03-30", "2025-06-06", "2026-03-20", "2026-05-27", "2027-03-10", "2027-05-17"]


def holiday(spent):
    """The holiday you spent the most around, compared with a normal day."""
    mine = spent[~spent.category.isin(AUTOMATIC)]
    if mine.empty:
        return None
    first, last = mine.date.min().normalize(), mine.date.max().normalize()
    daily = mine.groupby(mine.date.dt.normalize()).debit.sum().reindex(pd.date_range(first, last), fill_value=0)
    windows = []
    for year in range(first.year, last.year + 1):
        windows.append(("Valentine's", f"{year}-02-07", f"{year}-02-14"))
        easter_day = pd.Timestamp(easter(year))
        windows.append(("Easter", easter_day - pd.Timedelta(days=3), easter_day + pd.Timedelta(days=1)))
        windows.append(("Detty December", f"{year}-12-15", f"{year}-12-31"))
    for day in SALLAH:
        windows.append(("Sallah", pd.Timestamp(day) - pd.Timedelta(days=3), pd.Timestamp(day) + pd.Timedelta(days=1)))

    best = None
    for name, start, end in windows:
        start, end = pd.Timestamp(start), pd.Timestamp(end)
        if start < first or end > last:
            continue  # the statement doesn't cover all of it
        days = daily[start:end]
        ratio = days.mean() / daily.mean()
        if ratio >= 1.5 and (best is None or ratio > best["ratio"]):
            best = {"kind": "holiday", "score": min((ratio - 1) / 3, 1), "holiday": name,
                    "amount": naira(days.sum()), "ratio": round(float(ratio), 1)}
    return best


def transfers_out(spent):
    rows = spent[(spent.category == "Transfers") & (spent.party != "")]
    return rows.assign(person=rows.party.str.upper())


def circle(spent, received):
    """Your people: how many you paid, the one you send small amounts to all the time, and who sends money back."""
    sent = transfers_out(spent)
    found = []
    if (count := sent.person.nunique()) >= 5:
        found.append({"kind": "circle", "score": min(count / 60, 1) * 0.7, "people": count})

    stats = sent.groupby("person").debit.agg(["size", "median", "sum"])
    small = stats[(stats["median"] < 5000) & (stats["size"] >= 8)]
    if len(small):
        name = small["size"].idxmax()
        found.append({"kind": "small_often", "score": min(small.loc[name, "size"] / 40, 1),
                      "name": first_name(name), "times": int(small.loc[name, "size"]), "amount": naira(small.loc[name, "sum"])})

    got = received[(received.category == "Transfers") & (received.party != "")]
    both = pd.concat([sent.groupby("person").debit.sum(), got.groupby(got.party.str.upper()).credit.sum()], axis=1).dropna()
    if len(both) and both.min(axis=1).max() >= 5000:
        name = both.min(axis=1).idxmax()
        found.append({"kind": "back_and_forth", "score": 0.3 + min(both.min(axis=1).max() / 200_000, 0.6),
                      "name": first_name(name), "sent": naira(both.loc[name, "debit"]), "received": naira(both.loc[name, "credit"])})
    return found


def every_month(spent):
    """Someone you paid (almost) every month: rent, family, an ajo. Allows one missed month, as the
    statement's first and last months are often partial."""
    months = spent.date.dt.to_period("M").nunique()
    sent = transfers_out(spent)
    if months < 4 or sent.empty:
        return None
    per = sent.groupby("person").agg(months=("date", lambda d: d.dt.to_period("M").nunique()), amount=("debit", "sum"))
    loyal = per[per.months >= months - 1]
    if loyal.empty:
        return None
    name = loyal.amount.idxmax()
    reasons = sent[(sent.person == name) & (sent.note_category != "")].note_category
    return {"kind": "every_month", "score": 0.75, "name": first_name(name), "months": int(loyal.loc[name, "months"]),
            "of": months, "amount": naira(loyal.loc[name, "amount"]), "for": reasons.mode()[0] if len(reasons) else ""}


def betting(spent, received):
    """Staked vs won back, honestly."""
    staked = spent[spent.category == "Betting"].debit.sum()
    if not staked:
        return None
    return {"kind": "betting", "score": 0.85, "staked": naira(staked),
            "won": naira(received[received.category == "Betting"].credit.sum())}


def small_change(spent):
    """Payments under ₦500, and the stamp duty and SMS fees that quietly add up."""
    small = spent[(spent.debit < 500) & ~spent.category.isin(AUTOMATIC)]
    if len(small) < 10:
        return None
    fee = lambda pattern: naira(spent[spent.description.str.contains(pattern, case=False)].debit.sum())
    return {"kind": "small_change", "score": min(len(small) / 150, 1) * 0.7, "times": len(small),
            "amount": naira(small.debit.sum()), "stamp_duty": fee("Stamp Duty"), "sms": fee("SMS")}


def payment(row):
    return {"date": str(row.date.date()), "amount": naira(row.debit), "note": alert_note(row)}


def firsts_lasts(spent):
    """Your first and last spend of the period."""
    mine = spent[~spent.category.isin(AUTOMATIC)]
    if len(mine) < 2:
        return None
    return {"kind": "firsts_lasts", "score": 0.45, "first": payment(mine.iloc[0]), "last": payment(mine.iloc[-1])}


def one_off(spent):
    """Your biggest payment to something you paid only once all year."""
    mine = spent[~spent.category.isin([*AUTOMATIC, "Transfers", "Other"])]
    if mine.empty:
        return None
    notes = mine.apply(alert_note, axis=1)
    once = mine[notes.map(notes.value_counts()) == 1]
    if once.empty:
        return None
    return {"kind": "one_off", "score": 0.5, **payment(once.loc[once.debit.idxmax()])}


def insights(real):
    """Every check's finding, most surprising first."""
    real = real.sort_values("date", kind="stable")
    spent, received = real[real.debit > 0], real[real.credit > 0]
    found = [payday(spent, received), clock(spent), no_spend_streak(spent), airtime_streak(spent),
             favourite_day(spent), holiday(spent), every_month(spent), betting(spent, received),
             small_change(spent), firsts_lasts(spent), one_off(spent), *circle(spent, received)]
    found = [{**f, "score": round(float(f["score"]), 2)} for f in found if f]
    return sorted(found, key=lambda f: f["score"], reverse=True)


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
        "insights": insights(real),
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