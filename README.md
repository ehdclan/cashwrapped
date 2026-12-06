# CashWrapped

CashWrapped turns Nigerian bank statements into a year-in-review story,
in the style of Spotify Wrapped. You upload your statement PDFs, and the app
shows a set of slides about where your money went.

The backend reads the PDFs and finds the facts. The frontend turns those facts
into animated slides that you tap through on your phone.

## What it shows

Each Wrapped starts with three slides that everyone gets: an intro, the total
money that went out, and the total money that came in. It ends with your
*money personality* and a receipt for the year.

Between those, the app picks the 12 most surprising slides for you. Some
examples:

- How many days your pay lasts after payday.
- The person you sent the most money to, as a guessing game.
- Your spending at brands such as Chowdeck, Bokku Mart, and Chicken Republic.
- Your favourite day of the week to spend.
- The holiday you spent the most around, such as Detty December.
- Your longest stretch of days without spending.
- How much you staked on betting, and how much came back.

Before the slides start, you pick how the app talks to you: **Soft**,
**Honest**, **Roast me**, or **Pidgin**.

At the end, you can share chosen slides as images. Share images show first
names only, unless you choose full names.

## Supported banks

The app reads PDF statements from these banks:

- OPay
- PalmPay
- ALAT by Wema
- Kuda
- GTBank
- Access Bank

You can upload up to 5 statements at once, from the same bank or different
banks. Password-protected PDFs work if you enter the password.

## How it works

The backend processes a statement in four steps:

1. `statements.py` reads the PDF and finds each transaction: its date,
   description, money in, and money out. Each bank has its own layout, so each
   bank has its own reader.
2. `categorize.py` sorts each transaction into a category, such as Food,
   Transport, or Bank charges. It uses a list of patterns, and the first
   pattern that matches wins. It also removes moves between your own accounts,
   such as deposits into OPay's savings.
3. `wrapped.py` adds up the totals: spending by category, top people, biggest
   day, merchants, and so on.
4. `wrapped.py` also runs small checks that each look for one personal fact
   (an *insight*). Each insight gets a score from 0 to 1 for how surprising it
   is.

The frontend then builds the slides:

1. `Slides.tsx` turns the totals and insights into slides.
2. It keeps the 12 slides with the highest scores, plus the fixed slides, and
   puts them in story order.
3. `voice.ts` picks the words for each slide at random, in the tone you chose.
   This means that two Wrappeds for the same statements read differently.

## Project layout

```
cashwrapped/
├── backend/                  FastAPI server, Python 3.13, managed with uv
│   ├── api.py                The two endpoints, upload limits, rate limit
│   ├── statements.py         One PDF reader for each bank
│   ├── categorize.py         Category rules and own-account filtering
│   ├── wrapped.py            Totals, merchants, and insight checks
│   ├── explore.py            Prints a masked first page of a new statement
│   ├── test_api.py           API tests
│   ├── test_insights.py      Insight tests with made-up data
│   └── samples/              Your own statements for testing (not in git)
└── frontend/                 Next.js 16 app with React 19 and Motion
    ├── app/page.tsx          Homepage, upload form, loading screen
    ├── app/Slides.tsx        Slide building, scoring, and the slide player
    ├── app/insights.tsx      One slide layout for each insight
    ├── app/voice.ts          Every line of copy, in four tones
    ├── app/effects.tsx       Balloons, confetti, money notes, food, rider
    ├── app/share.tsx         Pick slides and share them as images
    ├── app/haptics.tsx       Vibration on Android, switch trick on iPhone
    ├── app/guide.tsx         "How to get your statement", one guide per bank
    └── public/               Brand logos and app icons
```

## Before you begin

Install these tools:

- [uv](https://docs.astral.sh/uv/), to run the Python backend. uv installs
  Python 3.13 for you.
- [Node.js](https://nodejs.org/) 20 or later, to run the frontend.

## Run the app on your computer

You run the backend and the frontend in two separate terminals.

### Start the backend

1. Open a terminal in the `backend` folder.
2. To install the packages and start the server, run this command:

   ```sh
   uv run fastapi dev api.py
   ```

   The terminal shows that the server is running at `http://127.0.0.1:8000`.

### Start the frontend

1. Open a second terminal in the `frontend` folder.
2. To install the packages, run this command:

   ```sh
   npm install
   ```

3. To start the development server, run this command:

   ```sh
   npm run dev
   ```

4. Open `http://localhost:3000` in your browser. The CashWrapped homepage
   appears.

To try it, upload one of your own bank statements.

## Settings

The app reads these settings from environment variables:

| Variable              | Where              | What it does                                       | Default                 |
| --------------------- | ------------------ | -------------------------------------------------- | ----------------------- |
| `NEXT_PUBLIC_API_URL` | `frontend/.env.local` | The address of the backend                      | `http://127.0.0.1:8000` |
| `FRONTEND_URL`        | Backend terminal   | The frontend address that may call the backend (CORS) | `http://localhost:3000` |

Write `NEXT_PUBLIC_API_URL` without a slash at the end.

The browser blocks calls from any page that isn't the address in
`FRONTEND_URL`. This rule is called cross-origin resource sharing (CORS). If
you see "Failed to fetch," check this setting first.

## Test on your phone

To open the app on your phone, you make both servers reachable from the
internet with VS Code port forwarding.

1. Start the backend and the frontend.
2. In VS Code, open the **Ports** panel.
3. Forward port `8000` and port `3000`. Set both to **Public**.
4. Copy the forwarded address of port `8000`. In the
   `frontend/.env.local` file, set `NEXT_PUBLIC_API_URL` to that address.
5. Restart the backend with `FRONTEND_URL` set to the forwarded address of
   port `3000`.
6. Restart the frontend.
7. On your phone, open the forwarded address of port `3000`.

The `frontend/next.config.ts` file already allows these forwarded addresses
in development (`allowedDevOrigins`).

Haptics on iPhone need iOS 18 or later, with **System Haptics** turned on in
**Settings > Sounds & Haptics**.

## API

The backend has two endpoints. Both take `multipart/form-data` uploads.

### `POST /wrapped`

Reads 1 to 5 statements and returns the Wrapped.

Form fields:

- `files`: the PDF files.
- `passwords`: one password for each file, in the same order. Send an empty
  string for a file with no password.

The response has two parts:

- `wrapped`: totals, categories, top people, merchants, the money personality,
  and `insights`.
- `people`: everyone you sent money to or received money from, with totals.

Each insight looks like this (made-up values):

```json
{"kind": "payday", "score": 0.8, "days": 6, "amount": 450000.0, "months": 11}
```

Errors:

- `400`: more than 5 files.
- `413`: a file is larger than 10 MB.
- `422`: a file isn't a PDF, the password is wrong, or the bank isn't
  supported.
- `429`: more than 20 requests from one IP address in an hour.

### `POST /peek`

Reads the first 2 pages of one statement and returns a few real transactions.
The loading screen shows them as bank alerts while `/wrapped` reads the whole
statement.

This endpoint never fails. If it can't read the file, it returns an empty
list, and the loading screen shows sample alerts instead.

## Run the tests

To run the backend tests, run this command in the `backend` folder:

```sh
uv run pytest
```

Some tests read real statements from `backend/samples/`. If a sample file is
missing, pytest skips that test. The insight tests use made-up data, so they
always run.

To check the frontend for type errors and lint problems, run these commands in
the `frontend` folder:

```sh
npx tsc --noEmit
npm run lint
```

## Privacy

Bank statements hold private information, so the app follows these rules:

- The backend reads each PDF in memory and never saves it.
- Error logs record only the type of error, never the statement's content.
- Share images use first names by default. The other people in your statement
  didn't agree to be posted.
- Real statements live only in `backend/samples/`, which git ignores.
  Never commit a statement, even for a test.

## Common changes

### Add a merchant

1. In the `backend/wrapped.py` file, add the brand name and a pattern to
   `MERCHANTS`. For example: `"Yakoyo": "YAKOYO"`.
2. If the brand sells food, also add the pattern to the `Food` rule in the
   `backend/categorize.py` file.
3. Optional: In the `frontend/app/voice.ts` file, add lines to
   `MERCHANT_LINES`. Without them, the slide says "went to Yakoyo."
4. Optional: Add the logo to `frontend/public/brands/`, and add an entry to
   `BRANDS` in the `frontend/app/Slides.tsx` file. Use logos only with the
   brand's permission.

### Add an insight

1. In the `backend/wrapped.py` file, write a function that returns
   `{"kind": ..., "score": ..., ...}` or `None`.
2. Add the function to the list in `insights()`.
3. In the `frontend/app/insights.tsx` file, add the kind to the `Insight` type
   and a `case` that builds its slide.
4. In the `frontend/app/voice.ts` file, add its lines for each tone.
5. In the `frontend/app/Slides.tsx` file, add the kind to a `found(...)` call
   in `buildSlides`, where it fits in the story.

### Add a bank

1. To see a new statement's layout without showing private details, run this
   command in the `backend` folder:

   ```sh
   uv run explore.py samples/newbank.pdf
   ```

   The script prints the first page with every letter and number masked. Only
   column titles, such as "Date" and "Balance," stay readable.

2. In the `backend/statements.py` file, write a `parse_newbank` function that
   returns the owner's name and a table with `date`, `description`, `debit`,
   `credit`, and `account`.
3. In `parse_statement`, add a check for text that only this bank's
   statements contain.
4. Check your reader: run `uv run statements.py samples/newbank.pdf`, and
   compare its totals with the summary at the top of the statement.

### Add a statement guide

1. Take screenshots of each step in the bank's app. Check that they show no
   names, account numbers, or balances.
2. To convert each screenshot to a JPEG that every browser can show, run this
   command in the bank's folder, such as `frontend/public/guides/kuda/`:

   ```sh
   sips -s format jpeg -s formatOptions 80 -Z 900 1.heic --out 1.jpg
   ```

3. In the `frontend/app/guide.tsx` file, add the steps to the bank's entry in
   `GUIDES`. Each step has one line of text and its screenshot's size.

Git ignores `.heic` files, so only the JPEG copies go online.

### Edit the copy

Every line the app says is in the `frontend/app/voice.ts` file. To add a line,
add it to any `honest`, `soft`, `roast`, or `pidgin` list. Lines that a tone
doesn't have fall back to its `honest` list.

## Can a model beat the rules?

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

## Known limits

- Rate limits are kept in memory. They reset when the server restarts, and
  each copy of the server counts separately.
- Only OPay statements print times, so only OPay users can get the night-owl
  slide.
- Most statements don't print a balance for every row. So "how long your pay
  lasts" measures spending since payday, not the balance.
- Sallah dates follow the moon, so they're typed into `SALLAH` in the
  `backend/wrapped.py` file. Add each new year's dates.
- Prices in `voice.ts`, such as a bag of rice, are rough Lagos prices from late
  2026. Update them as prices change.

## What's next

The next step is a machine learning model that sorts transactions into
categories. The plan is to compare it with the current pattern rules, and test
it on banks it wasn't trained on.
