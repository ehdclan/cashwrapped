import sys
from getpass import getpass

import numpy as np

from statements import parse_statement

# First match wins, so specific rules go before general ones
CATEGORIES = {
    "Bank charges": r"Stamp Duty|\bVAT\b|^COMM |SMS Alert|WTax",
    "Interest": r"Interest Earned|Int\.Pd",
    "Salary": r"SALARY|PAYROLL|\bWAGES?\b",
    "Betting": r"Betting|SPORTYBET|BET9JA|BETKING|1XBET|NAIRABET|MSPORT|BETWAY",
    "Electricity": r"Electricity|IKEDC|EKEDC|AEDC|PHED|IBEDC|EEDC|KEDCO",
    "TV & subscriptions": r"^TV\b|DSTV|GOTV|STARTIMES|SHOWMAX|NETFLIX|SPOTIFY|YOUTUBE|APPLE\.COM",
    "Airtime & data": r"Airtime|Mobile Data",
    "Bills": r"^Bills|SPECTRANET|STARLINK|\bWATER\b",
    "Food": r"CHOWDECK|GLOVO|CHICKEN REPUBLIC|\bKFC\b|DOMINO|BOKKU",
    "Transport": r"\bUBER\b|\bBOLT\b|INDRIVE",
    "Online shopping": r"JUMIA|KONGA|TEMU|ALIEXPRESS|Third-Party Merchant|PAYSTACK|FLUTTERWAVE",
    "Card": r"Card Payment",
    "Cash withdrawal": r"^CASH|\bATM\b",
    "Transfers": r"Transfer|NIP|Transfer to POS",
}

# Words people type in transfer notes. Checked against the note only, so a person named "Gift" isn't a gift.
NOTE_CATEGORIES = {
    "Food": r"food\w*|shawarma|parfait|cake|spag\w*|chicken|eggs?|amala|bread|beans|rice|suya|lunch|dinner|breakfast|drinks?|groceries|market|fruits?|snacks?",
    "Transport": r"transport|t ?fare|fare|cowry|keke|okada|fuel|petrol|bus|uber|bolt",
    "Rent & home": r"rent|house|cleaning|repairs?|fix|plumb\w*|electrician|inverter|solar|gas|installation",
    "Gifts": r"gifts?|birthday|bday|wedding|congrat\w*",
    "Church & giving": r"offering|tithe|seed|church|donation",
    "Family": r"upkeep|allowance|pocket money|school fees?|dad|daddy|mum|mummy|mom|mama|papa",
    "Loans": r"loan|repay\w*|borrow\w*|debt|owe|owing",
    "Looking good": r"hair|salon|barb(?:er|ing)|nails?|clothes|shoes?|lip\w*|makeup|perfume",
}

# Money moving between your own pockets (OWealth, SafeBox, ALAT goals): not real spending or income
INTERNAL = r"Withdrawal and Payment|Auto-save to OWealth|SafeBox|OWealth Deposit|ALAT SELF TO|^(?:Goal|Fixed|Initial)\b"


def categorize(owner, df):
    desc = df.description
    df = df.assign(category=np.select(
        [desc.str.contains(p, case=False) for p in CATEGORIES.values()], list(CATEGORIES), "Other"))

    # Who the money went to (name after "to") or came from (name after "from")
    sent_to = desc.str.extract(r"(?i)\bto\s+(.+?)(?:\s+from\b|\s*\||\s+-\s|$)")[0]
    got_from = desc.str.extract(r"(?i)\bfrom\s+(.+?)(?:\s*\||\s+-\s|$)")[0]
    df["party"] = sent_to.where(df.debit > 0, got_from).fillna("")

    to_self = df.party.str.lower().apply(lambda party: all(w in party for w in owner.lower().split()))
    df["transfer"] = df.category == "Transfers"
    df["internal"] = (desc.str.contains(INTERNAL, case=False)
                      | (to_self & df.transfer)
                      | ((df.account == "opay savings") & (df.category != "Interest")))

    # A transfer's note often says what it was for: "Transfer to Chinedu | ... | shawarma" is really Food
    note = desc.str.extract(r"(?:\||\s-\s)\s*([^|]*?)\s*$")[0].fillna("")  # after the last "|" (OPay) or " - " (ALAT)
    for name, words in reversed(NOTE_CATEGORIES.items()):  # reversed, so the first match wins
        df.loc[df.transfer & note.str.contains(rf"\b(?:{words})\b", case=False), "category"] = name
    return df


if __name__ == "__main__":
    df = categorize(*parse_statement(sys.argv[1], getpass("PDF password (press Enter if none): ") or None))
    print(f"Left out {df.internal.sum()} internal moves\n")
    print(df[~df.internal].groupby("category")[["debit", "credit"]].sum()
          .sort_values("debit", ascending=False).to_string(float_format="₦{:,.0f}".format))
