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

1. `statements.py` reads each PDF with a reader made for its bank, and finds
   every transaction.
2. `categorize.py` sorts each transaction into a category, such as Food or
   Transport, using pattern rules.
3. `wrapped.py` adds up the totals and looks for surprising facts about you
   (*insights*), each with a score from 0 to 1.
4. `Slides.tsx` keeps the 12 highest-scoring slides and puts them in story
   order.
5. `voice.ts` writes each slide in the tone you chose, picking lines at random.

## Run the app on your computer

You need [uv](https://docs.astral.sh/uv/) (it installs Python 3.13 for you)
and [Node.js](https://nodejs.org/) 20 or later.

1. To start the backend, run this command in the `backend` folder:

   ```sh
   uv run fastapi dev api.py
   ```

2. In a second terminal, to start the frontend, run these commands in the
   `frontend` folder:

   ```sh
   npm install
   npm run dev
   ```

3. Open `http://localhost:3000`. Upload a statement, or try the made-up year.

## Privacy

- Statements are read in memory and thrown away. They are never saved, not
  even to a temporary file.
- Logs record only the type of an error, never a statement's content.
- Share images show first names only, unless you choose full names.

Tests check the first two promises. See
[the privacy page](frontend/app/privacy/page.tsx) for the full wording.

## Can a model beat the rules?

I tested whether a learned classifier could sort transactions better than the
hand-written rules, on a bank it had never seen. It couldn't: the rules scored
93.4% against 55% for text-only models, which learned each bank's layout
rather than what the money was for. The app keeps the rules.
[Read the full experiment](docs/categorizer.md).

## More docs

- [Development](docs/development.md): project layout, settings, testing on
  your phone, the API, and common changes such as adding a bank.
- [Deploy for free](docs/deploy.md): the backend on Google Cloud Run and the
  frontend on Cloudflare.
- [The categorizer experiment](docs/categorizer.md).
