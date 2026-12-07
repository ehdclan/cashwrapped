# Can a model beat the rules?

CashWrapped sorts transactions with hand-written regex rules in `backend/categorize.py`. I tested whether a learned classifier could do better on a bank it has never seen, because every new user brings a statement format the app may not have been tuned on.

**Data.** 832 unique transactions from my own statements at five banks: OPay 581, ALAT 157, Access 45, GTB 32 and Kuda 17. People's names were replaced with `PERSON` and account numbers with `NUM` before the data was used (`backend/export_labels.py`). Labels started from the regex output. An LLM reviewed a masked view and corrected 55 of them (6.6%). I checked a random 50 and 49 were right (98%, 95% CI about 90–99.6%). The dataset isn't in the repo.

**Test.** Leave one bank out: train on four banks, test on the fifth, and repeat for each bank. Every transaction is predicted by a model that never saw its bank's format. I set the pass mark before running: a model had to beat the rules on both accuracy and macro F1.

| Method | Accuracy | Macro F1 |
|---|---|---|
| Regex rules | **93.4%** | **81.3** |
| Character n-grams + logistic regression | 54.8% | 29.4 |
| Same, random split (bank formats seen in training) | 91.3% | 77.2 |
| Character n-grams + the rules' category as an input | 92.7% | 71.7 |
| Sentence embeddings (`all-MiniLM-L6-v2`) + logistic regression | 56.1% | 34.6 |
| Sentence embeddings + the rules' category as an input | 92.7% | 70.3 |

**What I found.**

- Text-only models learn how each bank lays out its statements, not what the money was for: 91% when the formats are seen in training, 55% when they aren't.
- Given the rules' answer as an input, the models learn to trust it but can't learn the corrections. Each kind of correction (salary wording, supermarket card payments, money received with a brand in the note) appears at only one bank, so leaving that bank out removes every example.
- Pretrained embeddings helped on their own (GTB went from 59% to 94%) but added nothing once the rules were an input.
- The regex score is flattering: the labels started from its output, and the rules were written while looking at these statements. Even so, no model beat it.

**Decision.** The app keeps the rules. What would change the result is more varied data, meaning statements from other people, not a bigger model. To reproduce: put statements in `backend/samples/`, then from `backend/` run `uv run python export_labels.py`, label `data/labels.csv`, and run `uv run --group ml python train_categorizer.py`.

**Rule fixes from the errors.** The models' mistakes pointed to five general rule fixes: money in from a person stays a Transfer even when the note names a brand; supermarkets count as Food; "water" only means a water bill when it names a utility; "ATM Bills PYMT" and "POS PYMT" are card payments; and card words in a transfer's note are ignored. On the five banks the fixes came from (in-sample, masked text), accuracy went from 82.9% to 84.4% and macro F1 from 74.1 to 80.1. On a PalmPay statement none of the fixes were based on, accuracy went from 90.6% to 93.8%: one row out of 32 changed, and nothing got worse.
