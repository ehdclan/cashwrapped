"""Baseline categorizer: character n-grams + logistic regression, scored against the regex rules.

Run from backend/:  uv run python train_baseline.py
Leave-one-bank-out: train on four banks, test on the fifth, for each bank in turn,
so every row is guessed by a model that never saw its bank's format.
Prints scores only. The model's wrong guesses go to data/errors.csv (gitignored) for you to read.
"""
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, classification_report, f1_score
from sklearn.model_selection import KFold, cross_val_predict
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import OneHotEncoder

d = pd.read_csv("data/labels.csv")
# Direction matters (Salary and Interest only come in), so it goes in front of the text
d["text"] = d.direction.map({"in": "incoming", "out": "outgoing"}) + " " + d.description


def model(rules=False):
    features = [
        # Pieces of 2–5 letters inside words: "SPORTYBET" and "SportyBet9ja" still share most pieces
        ("chars", TfidfVectorizer(analyzer="char_wb", ngram_range=(2, 5), sublinear_tf=True), "text"),
    ]
    if rules:  # what the regex said, as one more input: the model learns when to trust it
        features.append(("regex", OneHotEncoder(handle_unknown="ignore"), ["regex"]))
    return make_pipeline(
        ColumnTransformer(features),
        # balanced: rare categories (Betting, Salary) count as much as Transfers
        LogisticRegression(max_iter=2000, class_weight="balanced"),
    )


def scores(name, truth, guess):
    return {"": name, "accuracy": accuracy_score(truth, guess),
            "macro F1": f1_score(truth, guess, average="macro", zero_division=0)}


# 1. Leave one bank out
parts = []
for bank in sorted(d.bank.unique()):
    train, test = d[d.bank != bank], d[d.bank == bank]
    parts.append(test.assign(model=model().fit(train, train.label).predict(test),
                             stacked=model(rules=True).fit(train, train.label).predict(test)))
out = pd.concat(parts)

per_bank = out.groupby("bank").apply(lambda g: pd.Series({
    "rows": len(g), "regex": f"{(g.regex == g.label).mean():.0%}", "model": f"{(g.model == g.label).mean():.0%}",
    "rules+model": f"{(g.stacked == g.label).mean():.0%}"}))
print("Accuracy on each bank, model trained on the other four:")
print(per_bank.to_string(), "\n")

# 2. For comparison: random 5-fold split, where every bank's format is seen in training
shuffled = cross_val_predict(model(), d, d.label, cv=KFold(5, shuffle=True, random_state=0))

print(pd.DataFrame([scores("regex rules", out.label, out.regex),
                    scores("model, unseen bank", out.label, out.model),
                    scores("rules+model, unseen bank", out.label, out.stacked),
                    scores("model, random split", d.label, shuffled)])
      .to_string(index=False, float_format="{:.1%}".format), "\n")

print("Rules+model, unseen bank, per category:")
print(classification_report(out.label, out.stacked, zero_division=0))

print("Rules+model, most common mistakes (right → guessed):")
wrong = out[out.stacked != out.label]
print(wrong.groupby(["label", "stacked"]).size().sort_values(ascending=False).head(10).to_string())

wrong[["bank", "direction", "description", "label", "regex", "model", "stacked"]].to_csv("data/errors.csv", index=False)
print(f"\n{len(wrong)} wrong guesses written to data/errors.csv")