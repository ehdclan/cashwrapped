"""Transaction categorizers scored against the regex rules.

Run from backend/:  uv run --group ml python train_categorizer.py
Leave-one-bank-out: train on four banks, test on the fifth, for each bank in turn,
so every row is guessed by a model that never saw its bank's format.
Prints scores only. The best model's wrong guesses go to data/errors.csv (gitignored) for you to read.
"""
import os

os.environ.setdefault("HF_HUB_DISABLE_TELEMETRY", "1")

import pandas as pd
from sentence_transformers import SentenceTransformer
from sklearn.compose import ColumnTransformer
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, classification_report, f1_score
from sklearn.model_selection import KFold, cross_val_predict
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import OneHotEncoder

EMBEDDER = "sentence-transformers/all-MiniLM-L6-v2"

d = pd.read_csv("data/labels.csv")
d["description"] = d.description.str.replace(r"^'(?=[=+\-@\t\r])", "", regex=True)  # export_labels.py escapes formulas
# Direction matters (Salary and Interest only come in), so it goes in front of the text
d["text"] = d.direction.map({"in": "incoming", "out": "outgoing"}) + " " + d.description

# A pretrained model turns each description into 384 numbers; similar meanings get similar numbers.
# It runs on this laptop: the first run downloads it (about 90 MB), no transaction data is sent.
vectors = SentenceTransformer(EMBEDDER).encode(d.text.tolist(), normalize_embeddings=True)
EMB = [f"e{i}" for i in range(vectors.shape[1])]
d = d.join(pd.DataFrame(vectors, columns=EMB, index=d.index))


def model(text, rules=False):
    if text == "chars":
        # Pieces of 2–5 letters inside words: "SPORTYBET" and "SportyBet9ja" still share most pieces
        features = [("chars", TfidfVectorizer(analyzer="char_wb", ngram_range=(2, 5), sublinear_tf=True), "text")]
    else:
        features = [("embeddings", "passthrough", EMB)]
    if rules:  # what the regex said, as one more input: the model learns when to trust it
        features.append(("regex", OneHotEncoder(handle_unknown="ignore"), ["regex"]))
    return make_pipeline(
        ColumnTransformer(features),
        # balanced: rare categories (Betting, Salary) count as much as Transfers.
        # C=10 for embeddings: their numbers are small, and the default C=1 holds the model back too much.
        LogisticRegression(max_iter=2000, class_weight="balanced", C=1 if text == "chars" else 10),
    )


MODELS = {"chars": ("chars",), "chars+rules": ("chars", True),
          "embeddings": ("embeddings",), "embeddings+rules": ("embeddings", True)}
BEST = "embeddings+rules"


def scores(name, truth, guess):
    return {"": name, "accuracy": accuracy_score(truth, guess),
            "macro F1": f1_score(truth, guess, average="macro", zero_division=0)}


# 1. Leave one bank out
parts = []
for bank in sorted(d.bank.unique()):
    train, test = d[d.bank != bank], d[d.bank == bank]
    parts.append(test.assign(**{name: model(*spec).fit(train, train.label).predict(test)
                                for name, spec in MODELS.items()}))
out = pd.concat(parts)

per_bank = out.groupby("bank").apply(lambda g: pd.Series(
    {"rows": len(g), **{c: f"{(g[c] == g.label).mean():.0%}" for c in ["regex", *MODELS]}}))
print("Accuracy on each bank, models trained on the other four:")
print(per_bank.to_string(), "\n")

# 2. For comparison: random 5-fold split, where every bank's format is seen in training
shuffled = cross_val_predict(model("chars"), d, d.label, cv=KFold(5, shuffle=True, random_state=0))

print(pd.DataFrame([scores("regex rules", out.label, out.regex),
                    *[scores(f"{name}, unseen bank", out.label, out[name]) for name in MODELS],
                    scores("chars, random split", d.label, shuffled)])
      .to_string(index=False, float_format="{:.1%}".format), "\n")

print(f"{BEST}, unseen bank, per category:")
print(classification_report(out.label, out[BEST], zero_division=0))

print(f"{BEST}, most common mistakes (right → guessed):")
wrong = out[out[BEST] != out.label]
print(wrong.groupby(["label", BEST]).size().sort_values(ascending=False).head(10).to_string())

wrong[["bank", "direction", "description", "label", "regex", *MODELS]].to_csv("data/errors.csv", index=False)
print(f"\n{len(wrong)} wrong guesses written to data/errors.csv")